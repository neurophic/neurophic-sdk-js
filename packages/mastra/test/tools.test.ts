import { Agent } from "@mastra/core/agent";
import type { MastraModelConfig } from "@mastra/core/llm";
import { RequestContext } from "@mastra/core/request-context";
import { MockLanguageModelV3 } from "ai/test";
import { NeurophicError } from "neurophic";
import { describe, expect, it } from "vitest";
import { z } from "zod";
import { createTools } from "../src/index";
import { recallInput, rememberInput } from "../src/schemas";
import { fakeClient } from "./fake";

type Generate = Extract<
	NonNullable<NonNullable<ConstructorParameters<typeof MockLanguageModelV3>[0]>["doGenerate"]>,
	(...args: never[]) => unknown
>;
const asModel = (model: MockLanguageModelV3) => model as unknown as MastraModelConfig;
type GenerateResult = Awaited<ReturnType<Generate>>;

function scriptedModel(
	toolName: string,
	args: Record<string, unknown>,
	answer: string,
	seen: string[],
) {
	let call = 0;
	const usage = {
		inputTokens: { total: 1, noCache: 1, cacheRead: 0, cacheWrite: 0 },
		outputTokens: { total: 1, text: 1, reasoning: 0 },
	};
	return new MockLanguageModelV3({
		doGenerate: async ({ prompt }): Promise<GenerateResult> => {
			call++;
			const last = prompt[prompt.length - 1];
			if (last?.role === "tool") {
				for (const part of last.content) {
					if (part.type === "tool-result") seen.push(JSON.stringify(part.output));
				}
			}
			return call === 1
				? {
						content: [
							{ type: "tool-call", toolCallId: "c1", toolName, input: JSON.stringify(args) },
						],
						finishReason: { unified: "tool-calls" as const, raw: "tool_calls" },
						usage,
						warnings: [],
					}
				: {
						content: [{ type: "text" as const, text: answer }],
						finishReason: { unified: "stop" as const, raw: "stop" },
						usage,
						warnings: [],
					};
		},
	});
}

describe("createTools", () => {
	it("names and describes the tools", () => {
		const { client } = fakeClient();
		const { remember, recall } = createTools({ client, identifier: "user-1" });

		expect(remember.id).toBe("remember");
		expect(recall.id).toBe("recall");
		expect(remember.description).toMatch(/long-term memory/);
		expect(recall.description).toMatch(/markdown/);
	});

	it("bounds the arguments the way the API does", () => {
		expect(recallInput.safeParse({ query: "" }).success).toBe(false);
		expect(recallInput.safeParse({ query: "x".repeat(2001) }).success).toBe(false);
		expect(recallInput.safeParse({ query: "coffee", limit: 50 }).success).toBe(false);
		expect(recallInput.safeParse({ query: "coffee", goal: "g".repeat(501) }).success).toBe(false);
		expect(recallInput.safeParse({ query: "coffee", since: "yesterday" }).success).toBe(false);
		expect(recallInput.safeParse({ query: "coffee", since: "2026-08-01", limit: 5 }).success).toBe(
			true,
		);
		expect(rememberInput.safeParse({ content: "" }).success).toBe(false);
		expect(rememberInput.safeParse({ content: "Prefers oat milk" }).success).toBe(true);

		const { client } = fakeClient();
		const { remember, recall } = createTools({ client, identifier: "user-1" });
		expect(remember.inputSchema).toBe(rememberInput);
		expect(recall.inputSchema).toBe(recallInput);
	});

	it("remember ingests under the identifier and name", async () => {
		const { client, calls } = fakeClient();
		const { remember } = createTools({ client, identifier: "user-1", name: "Ada" });

		const output = await remember.execute?.({ content: "Prefers oat milk" });

		expect(calls).toEqual([
			{
				method: "ingest",
				args: { identifier: "user-1", name: "Ada", content: "Prefers oat milk" },
			},
		]);
		expect(output).toEqual({ success: true, id: "mem_1", status: "queued" });
	});

	it("recall searches with the fixed options", async () => {
		const { client, calls } = fakeClient();
		const { recall } = createTools({
			client,
			identifier: "user-1",
			search: { roles: ["user", "assistant"], sources: true, rerank: "fast" },
		});

		const output = await recall.execute?.({
			query: "coffee",
			goal: "make breakfast",
			until: "2026-08-31",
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
		expect(output).toEqual({ result: "## Memories\n\nPrefers oat milk." });
	});

	it("runs inside a Mastra agent and the model sees the result", async () => {
		const { client, calls } = fakeClient();
		const seen: string[] = [];
		const agent = new Agent({
			id: "barista",
			name: "Barista",
			instructions: "You are a barista.",
			model: asModel(scriptedModel("recall", { query: "coffee" }, "Oat milk, as usual.", seen)),
			tools: createTools({ client, identifier: "user-1" }),
		});

		const result = await agent.generate("My usual?");

		expect(result.text).toBe("Oat milk, as usual.");
		expect(calls.map((c) => c.method)).toEqual(["retrieve"]);
		expect(seen).toEqual([
			JSON.stringify({ type: "json", value: { result: "## Memories\n\nPrefers oat milk." } }),
		]);
	});

	it("tells the model memory is unavailable when a call fails, and the run carries on", async () => {
		const { client } = fakeClient({
			retrieve: async () => {
				throw new NeurophicError(503, {
					error: { code: "SERVICE_UNAVAILABLE", message: "Try again later" },
				});
			},
		});
		const seen: string[] = [];
		const agent = new Agent({
			id: "barista",
			name: "Barista",
			instructions: "You are a barista.",
			model: asModel(
				scriptedModel("recall", { query: "coffee" }, "I can't check right now.", seen),
			),
			tools: createTools({ client, identifier: "user-1" }),
		});

		const result = await agent.generate("My usual?");

		expect(result.text).toBe("I can't check right now.");
		expect(seen).toEqual([
			JSON.stringify({
				type: "error-text",
				value: "Memory is unavailable right now: Try again later",
			}),
		]);
	});

	it("reports an API validation error as bad arguments", async () => {
		const { client } = fakeClient({
			retrieve: async () => {
				throw new NeurophicError(400, {
					error: { code: "VALIDATION_ERROR", message: "since must be a date" },
				});
			},
		});
		const { recall } = createTools({ client, identifier: "user-1" });

		await expect(recall.execute?.({ query: "coffee" })).rejects.toThrow(
			"Invalid arguments: since must be a date",
		);
	});

	it("reports an unexpected error without detail", async () => {
		const { client } = fakeClient({
			retrieve: async () => {
				throw new Error("boom");
			},
		});
		const { recall } = createTools({ client, identifier: "user-1" });

		await expect(recall.execute?.({ query: "coffee" })).rejects.toThrow(
			"Memory is unavailable right now.",
		);
	});

	it("tells the model memory is unavailable when remember fails", async () => {
		const { client } = fakeClient({
			ingest: async () => {
				throw new NeurophicError(503, {
					error: { code: "SERVICE_UNAVAILABLE", message: "Try again later" },
				});
			},
		});
		const { remember } = createTools({ client, identifier: "user-1" });

		await expect(remember.execute?.({ content: "Prefers oat milk" })).rejects.toThrow(
			"Memory is unavailable right now: Try again later",
		);
	});

	it("refuses an empty identifier up front", () => {
		const { client } = fakeClient();

		expect(() => createTools({ client, identifier: "" })).toThrow(
			"createTools needs an identifier",
		);
		expect(() => createTools({ client, identifier: undefined as unknown as string })).toThrow(
			"createTools needs an identifier",
		);
	});

	it("builds the tools per request from Mastra's request context", async () => {
		const { client, calls } = fakeClient();
		const seen: string[] = [];
		const agent = new Agent({
			id: "barista",
			name: "Barista",
			instructions: "You are a barista.",
			model: asModel(scriptedModel("recall", { query: "coffee" }, "Oat milk, as usual.", seen)),
			requestContextSchema: z.object({ userId: z.string() }),
			tools: ({ requestContext }) =>
				createTools({ client, identifier: requestContext.get("userId") }),
		});
		const requestContext = new RequestContext();
		requestContext.set("userId", "user-from-request");

		const result = await agent.generate("My usual?", { requestContext });

		expect(result.text).toBe("Oat milk, as usual.");
		expect(calls[0]?.args).toMatchObject({ identifier: "user-from-request", query: "coffee" });
	});
});
