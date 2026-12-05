import { beforeEach, describe, expect, it, vi } from "vitest";
import { Neurophic } from "../src/index";
import { json, queued, stubFetch } from "./helpers";

declare const __VERSION__: string;

beforeEach(() => {
	vi.stubEnv("NEUROPHIC_API_KEY", undefined);
});

describe("constructing a client", () => {
	it("requires an api key", () => {
		expect(() => new Neurophic()).toThrow("apiKey is required");
	});

	it("reads the api key from the environment", () => {
		vi.stubEnv("NEUROPHIC_API_KEY", "nph_env");

		expect(new Neurophic()).toBeInstanceOf(Neurophic);
	});

	it("trims trailing slashes from the base url", async () => {
		const sent = stubFetch([json(200, { result: "" })]);

		await new Neurophic({ apiKey: "nph_test", baseURL: "https://example.test///" }).context({
			identifier: "user-1",
			query: "q",
		});

		expect(sent[0]?.url).toBe("https://example.test/v1/context");
	});
});

describe("ingest", () => {
	it("posts to the api with the standard headers and returns the receipt", async () => {
		const sent = stubFetch([queued()]);
		const client = new Neurophic({ apiKey: "nph_test" });

		const receipt = await client.ingest({ identifier: "user-1", content: "User prefers oat milk" });

		expect(receipt).toEqual({ id: "mem_1", status: "queued" });
		expect(sent[0]).toMatchObject({
			url: "https://api.neurophic.ai/v1/ingest",
			method: "POST",
			headers: {
				authorization: "Bearer nph_test",
				"user-agent": `neurophic-js/${__VERSION__}`,
				"content-type": "application/json",
			},
			body: { identifier: "user-1", content: "User prefers oat milk" },
		});
	});

	it("drops undefined fields so the strict server schema accepts the body", async () => {
		const sent = stubFetch([queued()]);

		await new Neurophic({ apiKey: "nph_test" }).ingest({
			identifier: "user-1",
			content: "Content only",
			name: undefined,
			role: undefined,
		});

		expect(sent[0]?.body).toEqual({ identifier: "user-1", content: "Content only" });
	});

	it("sends name, occurredAt and role, with dates as ISO 8601", async () => {
		const sent = stubFetch([queued()]);

		await new Neurophic({ apiKey: "nph_test" }).ingest({
			identifier: "user-1",
			content: "Moved to Bath",
			name: "Ada",
			occurredAt: new Date("2026-03-14T10:30:00.250Z"),
			role: "assistant",
		});

		expect(sent[0]?.body).toEqual({
			identifier: "user-1",
			content: "Moved to Bath",
			name: "Ada",
			occurredAt: "2026-03-14T10:30:00.250Z",
			role: "assistant",
		});
	});
});

describe("context", () => {
	it("returns the result and sends the search options", async () => {
		const sent = stubFetch([json(200, { result: "- Prefers oat milk (memory, 2026-09-01)" })]);

		const { result } = await new Neurophic({ apiKey: "nph_test" }).context({
			identifier: "user-1",
			query: "coffee",
			roles: ["user", "assistant"],
			sources: true,
			rerank: "fast",
		});

		expect(result).toBe("- Prefers oat milk (memory, 2026-09-01)");
		expect(sent[0]?.body).toEqual({
			identifier: "user-1",
			query: "coffee",
			roles: ["user", "assistant"],
			sources: true,
			rerank: "fast",
		});
	});
});

describe("retrieve", () => {
	it("returns markdown by default and sends every option", async () => {
		const sent = stubFetch([json(200, { result: "## Memories" })]);

		const { result } = await new Neurophic({ apiKey: "nph_test" }).retrieve({
			identifier: "user-1",
			query: "coffee",
			goal: "make breakfast",
			since: "2026-08-01",
			until: new Date("2026-08-31T23:59:59Z"),
			roles: ["assistant"],
			limit: 10,
			referenceDate: "2026-08-19",
			sources: true,
			rerank: "thorough",
		});

		expect(result).toBe("## Memories");
		expect(sent[0]).toMatchObject({
			url: "https://api.neurophic.ai/v1/retrieve",
			body: {
				identifier: "user-1",
				query: "coffee",
				goal: "make breakfast",
				since: "2026-08-01",
				until: "2026-08-31T23:59:59.000Z",
				roles: ["assistant"],
				limit: 10,
				referenceDate: "2026-08-19",
				sources: true,
				rerank: "thorough",
			},
		});
	});

	it("returns the structured result with format json", async () => {
		const structured = { memories: [{ id: "mem_1" }], observations: [], patterns: [], sources: [] };
		const sent = stubFetch([json(200, { result: structured })]);

		const { result } = await new Neurophic({ apiKey: "nph_test" }).retrieve({
			identifier: "user-1",
			query: "coffee",
			format: "json",
		});

		expect(result).toEqual(structured);
		expect(sent[0]?.body).toEqual({ identifier: "user-1", query: "coffee", format: "json" });
	});
});

describe("timeouts and abort", () => {
	it("sends a timeout signal with every request", async () => {
		const sent = stubFetch([queued()]);

		await new Neurophic({ apiKey: "nph_test", timeout: 5_000 }).ingest({
			identifier: "u",
			content: "c",
		});

		expect(sent[0]?.signal).toBeInstanceOf(AbortSignal);
		expect(sent[0]?.signal?.aborted).toBe(false);
	});

	it("lets the caller's own abort through unchanged", async () => {
		stubFetch([queued()]);
		const controller = new AbortController();
		controller.abort();

		await expect(
			new Neurophic({ apiKey: "nph_test" }).ingest(
				{ identifier: "u", content: "c" },
				{ signal: controller.signal },
			),
		).rejects.toMatchObject({ name: "AbortError" });
	});
});
