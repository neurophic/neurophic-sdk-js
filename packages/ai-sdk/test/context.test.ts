import { describe, expect, it } from "vitest";
import { withContext } from "../src/index";
import { fakeClient } from "./fake";

describe("withContext", () => {
	it("appends the context block to the system prompt", async () => {
		const { client, calls } = fakeClient();

		const system = await withContext(client, {
			identifier: "user-1",
			query: "coffee",
			system: "You are a barista.",
			sources: true,
		});

		expect(system).toBe(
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

	it("returns the block alone when there is no system prompt", async () => {
		const { client } = fakeClient();

		expect(await withContext(client, { identifier: "user-1", query: "coffee" })).toBe(
			"## Context from memory\n- Prefers oat milk. (memory)",
		);
	});

	it("returns the system prompt unchanged when nothing is relevant or memory fails", async () => {
		const empty = fakeClient({ context: async () => ({ result: "" }) });
		const failing = fakeClient({
			context: async () => {
				throw new Error("down");
			},
		});

		expect(await withContext(empty.client, { identifier: "u", query: "q", system: "Base" })).toBe(
			"Base",
		);
		expect(await withContext(failing.client, { identifier: "u", query: "q", system: "Base" })).toBe(
			"Base",
		);
		expect(await withContext(failing.client, { identifier: "u", query: "q" })).toBe("");
	});

	it("uses a custom template", async () => {
		const { client } = fakeClient();

		const system = await withContext(client, {
			identifier: "user-1",
			query: "coffee",
			system: "Base",
			template: (context, base) => `${base}\n<memory>${context}</memory>`,
		});

		expect(system).toBe("Base\n<memory>- Prefers oat milk. (memory)</memory>");
	});
});
