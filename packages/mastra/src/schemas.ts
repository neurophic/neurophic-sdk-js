import { z } from "zod";

const isoDate = () => z.iso.datetime({ offset: true }).or(z.iso.date());

export const rememberInput = z.object({
	content: z.string().min(1).max(10_000).describe("The information to remember"),
});

export const rememberOutput = z.object({
	success: z.literal(true),
	id: z.string(),
	status: z.string(),
});

export const recallInput = z.object({
	query: z.string().min(1).max(2000).describe("What to search for"),
	goal: z
		.string()
		.max(500)
		.optional()
		.describe("Current goal or intent to influence relevance ranking"),
	since: isoDate().optional().describe("ISO 8601 date; only return memories after this date"),
	until: isoDate().optional().describe("ISO 8601 date; only return memories before this date"),
	limit: z
		.number()
		.int()
		.min(1)
		.max(20)
		.optional()
		.describe("Maximum number of results per role (default 10)"),
});

export const recallOutput = z.object({
	result: z.string(),
});
