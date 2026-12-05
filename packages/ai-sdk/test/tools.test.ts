import type { ToolSet } from "ai";
import { describe, expect, it } from "vitest";
import { createTools } from "../src/index";
import { callOptions, fakeClient } from "./fake";

describe("createTools", () => {
	it("remember ingests under the identifier and name", async () => {
		const { client, calls } = fakeClient();
		const { remember } = createTools({ client, identifier: "user-1", name: "Ada" });

		const output = await remember.execute?.({ content: "Prefers oat milk" }, callOptions);

		expect(calls).toEqual([
			{
				method: "ingest",
				args: { identifier: "user-1", name: "Ada", content: "Prefers oat milk" },
			},
		]);
		expect(output).toEqual({ success: true, id: "mem_1", status: "queued" });
	});

	it("recall searches with the fixed search options and returns the markdown result", async () => {
		const { client, calls } = fakeClient();
		const { recall } = createTools({
			client,
			identifier: "user-1",
			search: { roles: ["user", "assistant"], sources: true, rerank: "fast" },
		});

		const output = await recall.execute?.(
			{
				query: "coffee",
				goal: "make breakfast",
				since: undefined,
				until: "2026-08-31",
				limit: undefined,
			},
			callOptions,
		);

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

	it("is usable as a whole tool set", () => {
		const { client } = fakeClient();
		const tools: ToolSet = createTools({ client, identifier: "user-1" });

		expect(Object.keys(tools).sort()).toEqual(["recall", "remember"]);
	});

	it("describes both tools for the model", () => {
		const { client } = fakeClient();
		const { remember, recall } = createTools({ client, identifier: "user-1" });

		expect(remember.description).toMatch(/long-term memory/);
		expect(recall.description).toMatch(/markdown/);
		expect(remember.inputSchema).toBeDefined();
		expect(recall.inputSchema).toBeDefined();
	});

	it("lets a failed memory call surface as a tool error", async () => {
		const { client } = fakeClient({
			retrieve: async () => {
				throw new Error("down");
			},
		});
		const { recall } = createTools({ client, identifier: "user-1" });

		await expect(recall.execute?.({ query: "coffee" }, callOptions)).rejects.toThrow("down");
	});
});
