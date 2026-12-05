import type { FunctionTool, ToolInputParameters } from "@openai/agents";
import { Agent, invokeFunctionTool, RunContext, Runner, user } from "@openai/agents";
import { assistantMessage, functionCall, ScriptedModel } from "@openai/agents/testing";
import { NeurophicError } from "neurophic";
import { describe, expect, it } from "vitest";
import { createTools } from "../src/index";
import { fakeClient } from "./fake";

const invoke = <T extends ToolInputParameters>(
	tool: FunctionTool<unknown, T, unknown>,
	input: object,
) => invokeFunctionTool({ tool, runContext: new RunContext(), input: JSON.stringify(input) });

describe("createTools", () => {
	it("names the tools remember and recall", () => {
		const { client } = fakeClient();
		const { remember, recall } = createTools({ client, identifier: "user-1" });

		expect(remember.name).toBe("remember");
		expect(recall.name).toBe("recall");
	});

	it("keeps every parameter required, as strict tool schemas need", () => {
		const { client } = fakeClient();
		const { recall } = createTools({ client, identifier: "user-1" });

		const schema = recall.parameters as { properties: Record<string, unknown>; required: string[] };
		expect(recall.strict).toBe(true);
		expect(schema.required.sort()).toEqual(Object.keys(schema.properties).sort());
	});

	it("remember ingests under the identifier and name", async () => {
		const { client, calls } = fakeClient();
		const { remember } = createTools({ client, identifier: "user-1", name: "Ada" });

		const output = await invoke(remember, { content: "Prefers oat milk" });

		expect(calls).toEqual([
			{
				method: "ingest",
				args: { identifier: "user-1", name: "Ada", content: "Prefers oat milk" },
			},
		]);
		expect(output).toEqual({ success: true, id: "mem_1", status: "queued" });
	});

	it("recall searches with the fixed search options and returns markdown", async () => {
		const { client, calls } = fakeClient();
		const { recall } = createTools({
			client,
			identifier: "user-1",
			search: { roles: ["user", "assistant"], sources: true, rerank: "fast" },
		});

		const output = await invoke(recall, {
			query: "coffee",
			goal: "make breakfast",
			since: null,
			until: "2026-08-31",
			limit: null,
		});

		expect(calls).toEqual([
			{
				method: "retrieve",
				args: {
					identifier: "user-1",
					query: "coffee",
					goal: "make breakfast",
					since: undefined,
					until: "2026-08-31",
					limit: undefined,
					roles: ["user", "assistant"],
					sources: true,
					rerank: "fast",
				},
			},
		]);
		expect(output).toBe("## Memories\n\nPrefers oat milk.");
	});

	it("tells the model memory is unavailable instead of failing the run", async () => {
		const { client } = fakeClient({
			retrieve: async () => {
				throw new NeurophicError(503, {
					error: { code: "SERVICE_UNAVAILABLE", message: "Maintenance" },
				});
			},
		});
		const { recall } = createTools({ client, identifier: "user-1" });

		const output = await invoke(recall, {
			query: "coffee",
			goal: null,
			since: null,
			until: null,
			limit: null,
		});

		expect(output).toBe("Memory is unavailable right now: Maintenance");
	});

	it("runs end to end inside an agent, with no model or API involved", async () => {
		const { client, calls } = fakeClient();
		const { remember, recall } = createTools({ client, identifier: "user-1" });
		const agent = new Agent({
			name: "Barista",
			instructions: "You are a barista.",
			tools: [remember, recall],
			model: new ScriptedModel([
				[
					functionCall(
						"recall",
						{ query: "coffee", goal: null, since: null, until: null, limit: null },
						{ callId: "call_1" },
					),
				],
				[assistantMessage("Oat milk, as usual.")],
			]),
		});
		const runner = new Runner({ tracingDisabled: true });

		const result = await runner.run(agent, [user("My usual please")]);

		expect(calls.map((call) => call.method)).toEqual(["retrieve"]);
		expect(result.finalOutput).toBe("Oat milk, as usual.");
	});
});
