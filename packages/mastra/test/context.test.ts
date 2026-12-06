import { describe, expect, it } from "vitest";
import { MAX_QUERY_LENGTH, withContext } from "../src/index";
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

	it("cuts a long query to the limit the API accepts", async () => {
		const { client, calls } = fakeClient();

		await withContext(client, { identifier: "user-1", query: "x".repeat(MAX_QUERY_LENGTH + 500) });

		expect(calls[0]?.args).toMatchObject({ query: "x".repeat(MAX_QUERY_LENGTH) });
	});
});
