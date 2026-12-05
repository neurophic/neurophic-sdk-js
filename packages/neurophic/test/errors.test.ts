import { beforeEach, describe, expect, it } from "vitest";
import {
	Neurophic,
	NeurophicConnectionError,
	NeurophicError,
	NeurophicTimeoutError,
} from "../src/index";
import { empty, json, stubFetch, text } from "./helpers";

let client: Neurophic;

beforeEach(() => {
	client = new Neurophic({ apiKey: "nph_test" });
});

const context = () => client.context({ identifier: "user-1", query: "query" });

describe("errors", () => {
	it("parses the standard error envelope", async () => {
		stubFetch([json(401, { error: { code: "UNAUTHORIZED", message: "Invalid API key" } })]);

		const error = await context().catch((caught: unknown) => caught);

		expect(error).toBeInstanceOf(NeurophicError);
		expect(error).toMatchObject({
			name: "NeurophicError",
			status: 401,
			code: "UNAUTHORIZED",
			message: "Invalid API key",
			details: undefined,
		});
	});

	it("parses validation details", async () => {
		stubFetch([
			json(400, {
				error: {
					code: "VALIDATION_ERROR",
					message: "Invalid request",
					details: [{ field: "content", message: "Content cannot be empty." }],
				},
			}),
		]);

		const error = await client
			.ingest({ identifier: "user-1", content: "" })
			.catch((caught: unknown) => caught);

		expect(error).toMatchObject({
			code: "VALIDATION_ERROR",
			details: [{ field: "content", message: "Content cannot be empty." }],
		});
	});

	it("keeps extra error fields reachable through body", async () => {
		stubFetch([
			json(402, {
				error: { code: "INSUFFICIENT_CREDIT", message: "Top up", balance: 0.1, required: 0.2 },
			}),
		]);

		const error = (await context().catch((caught: unknown) => caught)) as NeurophicError;

		expect(error.body).toEqual({
			error: { code: "INSUFFICIENT_CREDIT", message: "Top up", balance: 0.1, required: 0.2 },
		});
	});

	it("degrades gracefully on non-json error bodies", async () => {
		stubFetch([text(403, "<html>403 Forbidden</html>")]);

		const error = await context().catch((caught: unknown) => caught);

		expect(error).toMatchObject({
			status: 403,
			code: "UNKNOWN",
			message: "<html>403 Forbidden</html>",
		});
	});

	it("falls back to a status message on empty error bodies", async () => {
		stubFetch([empty(500)]);

		const error = await context().catch((caught: unknown) => caught);

		expect(error).toMatchObject({ status: 500, code: "UNKNOWN", message: "HTTP 500 error" });
	});

	it("maps a fetch timeout to a timeout error", async () => {
		stubFetch([new DOMException("The operation timed out.", "TimeoutError")]);

		const error = await context().catch((caught: unknown) => caught);

		expect(error).toBeInstanceOf(NeurophicTimeoutError);
		expect(error).toMatchObject({
			status: 0,
			code: "TIMEOUT",
			message: "Request timed out after 30000ms.",
		});
	});

	it("maps a network failure to a connection error with its cause", async () => {
		const failure = new TypeError("fetch failed");
		stubFetch([failure]);

		const error = await context().catch((caught: unknown) => caught);

		expect(error).toBeInstanceOf(NeurophicConnectionError);
		expect(error).toMatchObject({ status: 0, code: "CONNECTION_ERROR", cause: failure });
	});

	it("every transport failure is a NeurophicError", async () => {
		stubFetch([new TypeError("fetch failed")]);

		await expect(context()).rejects.toBeInstanceOf(NeurophicError);
	});
});
