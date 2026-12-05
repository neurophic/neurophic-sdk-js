import { tool } from "@openai/agents";
import { NeurophicError } from "neurophic";
import { z } from "zod";
import type { NeurophicToolOptions } from "./types";

const isoDate = () => z.iso.datetime({ offset: true }).or(z.iso.date());

const unavailable = (error: unknown) =>
	error instanceof NeurophicError
		? `Memory is unavailable right now: ${error.message}`
		: "Memory is unavailable right now.";

export function createTools(options: NeurophicToolOptions) {
	const { client, identifier, name, search } = options;

	const remember = tool({
		name: "remember",
		description:
			"Store something worth remembering about the user in long-term memory. Writes are queued, not stored instantly.",
		parameters: z.object({
			content: z.string().min(1).max(10_000).describe("The information to remember"),
		}),
		execute: async ({ content }) => {
			const { id, status } = await client.ingest({ identifier, name, content });
			return { success: true, id, status };
		},
		errorFunction: (_context, error) => unavailable(error),
	});

	const recall = tool({
		name: "recall",
		description:
			"Search the user's long-term memory for relevant information, returned as markdown.",
		parameters: z.object({
			query: z.string().min(1).max(2000).describe("What to search for"),
			goal: z
				.string()
				.max(500)
				.nullable()
				.describe("Current goal or intent, to influence relevance ranking; null when none"),
			since: isoDate()
				.nullable()
				.describe("ISO 8601 date; only memories observed after it, or null"),
			until: isoDate()
				.nullable()
				.describe("ISO 8601 date; only memories observed before it, or null"),
			limit: z
				.number()
				.int()
				.min(1)
				.max(20)
				.nullable()
				.describe("Maximum results per role, 1-20; null for the default of 10"),
		}),
		execute: async ({ query, goal, since, until, limit }) => {
			const { result } = await client.retrieve({
				identifier,
				query,
				goal: goal ?? undefined,
				since: since ?? undefined,
				until: until ?? undefined,
				limit: limit ?? undefined,
				...search,
			});
			return result;
		},
		errorFunction: (_context, error) => unavailable(error),
	});

	return { remember, recall };
}
