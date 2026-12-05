import { beforeEach, describe, expect, it } from "vitest";
import { Neurophic } from "../src/index";
import { empty, json, MEMORY, stubFetch } from "./helpers";

let client: Neurophic;

beforeEach(() => {
	client = new Neurophic({ apiKey: "nph_test" });
});

describe("client.memory", () => {
	it("lists memories by query string with defaults omitted", async () => {
		const sent = stubFetch([json(200, { memories: [MEMORY], page: 1, perPage: 20, total: 1 })]);

		const page = await client.memory.list({ identifier: "user-1" });

		expect(sent[0]).toMatchObject({
			method: "GET",
			url: "https://api.neurophic.ai/v1/memories?identifier=user-1",
		});
		expect(sent[0]?.headers["content-type"]).toBeUndefined();
		expect(page.memories[0]?.phase).toBe("long_term");
		expect(page.total).toBe(1);
	});

	it("sends page and perPage when provided", async () => {
		const sent = stubFetch([json(200, { memories: [], page: 2, perPage: 10, total: 12 })]);

		await client.memory.list({ identifier: "user-1", page: 2, perPage: 10 });

		expect(sent[0]?.url).toBe(
			"https://api.neurophic.ai/v1/memories?identifier=user-1&page=2&perPage=10",
		);
	});

	it("gets a memory by id", async () => {
		const sent = stubFetch([json(200, MEMORY)]);

		const memory = await client.memory.get("mem_1", { identifier: "user-1" });

		expect(sent[0]).toMatchObject({
			method: "GET",
			url: "https://api.neurophic.ai/v1/memories/mem_1?identifier=user-1",
		});
		expect(memory.id).toBe("mem_1");
	});

	it("url-encodes memory ids", async () => {
		const sent = stubFetch([json(200, MEMORY)]);

		await client.memory.get("../../v1/ingest", { identifier: "user-1" });

		expect(sent[0]?.url).toBe(
			"https://api.neurophic.ai/v1/memories/..%2F..%2Fv1%2Fingest?identifier=user-1",
		);
	});

	it("deletes a memory and resolves to nothing on 204", async () => {
		const sent = stubFetch([empty(204)]);

		await expect(client.memory.delete("mem_1", { identifier: "user-1" })).resolves.toBeUndefined();

		expect(sent[0]).toMatchObject({
			method: "DELETE",
			url: "https://api.neurophic.ai/v1/memories/mem_1?identifier=user-1",
		});
		expect(sent[0]?.body).toBeUndefined();
	});

	it("only sends restorePrevious when true", async () => {
		const sent = stubFetch([empty(204), empty(204)]);

		await client.memory.delete("mem_1", { identifier: "user-1", restorePrevious: true });
		await client.memory.delete("mem_2", { identifier: "user-1" });

		expect(sent[0]?.url).toBe(
			"https://api.neurophic.ai/v1/memories/mem_1?identifier=user-1&restorePrevious=true",
		);
		expect(sent[1]?.url).toBe("https://api.neurophic.ai/v1/memories/mem_2?identifier=user-1");
	});
});
