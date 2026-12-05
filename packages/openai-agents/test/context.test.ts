import { Agent, Runner, user } from "@openai/agents";
import { assistantMessage, ScriptedModel } from "@openai/agents/testing";
import { describe, expect, it } from "vitest";
import { createContextFilter, latestUserText, withContext } from "../src/index";
import { fakeClient } from "./fake";

describe("withContext", () => {
	it("appends the context block to the instructions", async () => {
		const { client, calls } = fakeClient();

		const instructions = await withContext(client, {
			identifier: "user-1",
			query: "coffee",
			instructions: "You are a barista.",
			sources: true,
		});

		expect(instructions).toBe(
			"You are a barista.\n\n## Context from memory\n- Prefers oat milk. (memory)",
		);
		expect(calls).toEqual([
			{
				method: "context",
				args: {
					identifier: "user-1",
					query: "coffee",
					roles: undefined,
					sources: true,
					rerank: undefined,
				},
			},
		]);
	});

	it("returns the block alone when there are no instructions", async () => {
		const { client } = fakeClient();

		expect(await withContext(client, { identifier: "user-1", query: "coffee" })).toBe(
			"## Context from memory\n- Prefers oat milk. (memory)",
		);
	});

	it("returns the instructions unchanged when nothing is relevant or memory fails", async () => {
		const empty = fakeClient({ context: async () => ({ result: "" }) });
		const failing = fakeClient({
			context: async () => {
				throw new Error("down");
			},
		});

		expect(
			await withContext(empty.client, { identifier: "u", query: "q", instructions: "Base" }),
		).toBe("Base");
		expect(
			await withContext(failing.client, { identifier: "u", query: "q", instructions: "Base" }),
		).toBe("Base");
		expect(await withContext(failing.client, { identifier: "u", query: "q" })).toBe("");
	});

	it("uses a custom template", async () => {
		const { client } = fakeClient();

		const instructions = await withContext(client, {
			identifier: "user-1",
			query: "coffee",
			instructions: "Base",
			template: (context, base) => `${base}\n<memory>${context}</memory>`,
		});

		expect(instructions).toBe("Base\n<memory>- Prefers oat milk. (memory)</memory>");
	});
});

describe("latestUserText", () => {
	it("finds the last user message, as text or as parts", () => {
		expect(latestUserText([user("first"), user("second")])).toBe("second");
		expect(
			latestUserText([
				user([
					{ type: "input_text", text: "a" },
					{ type: "input_text", text: "b" },
				]),
			]),
		).toBe("a\nb");
		expect(latestUserText([{ role: "assistant", status: "completed", content: [] }])).toBe("");
		expect(latestUserText([])).toBe("");
	});
});

describe("createContextFilter", () => {
	it("adds context for the latest user message to the instructions", async () => {
		const { client, calls } = fakeClient();
		const filter = createContextFilter(client, { identifier: "user-1", rerank: "fast" });

		const modelData = await filter({
			modelData: { input: [user("old"), user("coffee")], instructions: "Base" },
			agent: new Agent({ name: "a" }),
			context: undefined,
		});

		expect(modelData.instructions).toBe(
			"Base\n\n## Context from memory\n- Prefers oat milk. (memory)",
		);
		expect(modelData.input).toHaveLength(2);
		expect(calls[0]?.args).toMatchObject({ identifier: "user-1", query: "coffee", rerank: "fast" });
	});

	it("leaves a turn without a user message alone", async () => {
		const { client, calls } = fakeClient();
		const filter = createContextFilter(client, { identifier: "user-1" });

		const modelData = { input: [], instructions: "Base" };
		expect(await filter({ modelData, agent: new Agent({ name: "a" }), context: undefined })).toBe(
			modelData,
		);
		expect(calls).toEqual([]);
	});

	it("puts memory in front of a running agent on every turn", async () => {
		const { client, calls } = fakeClient();
		const agent = new Agent({
			name: "Barista",
			instructions: "You are a barista.",
			model: new ScriptedModel([[assistantMessage("Oat milk, as usual.")]]),
		});
		const runner = new Runner({
			tracingDisabled: true,
			callModelInputFilter: createContextFilter(client, { identifier: "user-1" }),
		});

		const result = await runner.run(agent, "My usual please");

		expect(result.finalOutput).toBe("Oat milk, as usual.");
		expect(calls).toEqual([
			{
				method: "context",
				args: {
					identifier: "user-1",
					query: "My usual please",
					roles: undefined,
					sources: undefined,
					rerank: undefined,
				},
			},
		]);
	});
});
