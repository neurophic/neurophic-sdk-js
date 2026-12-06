import { createTool } from "@mastra/core/tools";
import { NeurophicError } from "neurophic";
import { recallInput, recallOutput, rememberInput, rememberOutput } from "./schemas";
import type { NeurophicToolOptions, NeurophicTools } from "./types";

const toolError = (error: unknown): Error => {
	if (error instanceof NeurophicError) {
		if (error.code === "VALIDATION_ERROR") {
			return new Error(`Invalid arguments: ${error.message}`);
		}
		return new Error(`Memory is unavailable right now: ${error.message}`);
	}
	return new Error("Memory is unavailable right now.");
};

export function createTools(options: NeurophicToolOptions): NeurophicTools {
	const { client, identifier, name, search } = options;
	if (!identifier) {
		throw new Error("createTools needs an identifier: whose memory the tools read and write.");
	}

	const remember = createTool({
		id: "remember",
		description: "Store information in long-term memory. Writes are queued, not stored instantly.",
		inputSchema: rememberInput,
		outputSchema: rememberOutput,
		execute: async ({ content }) => {
			try {
				const { id, status } = await client.ingest({ identifier, name, content });
				return { success: true as const, id, status };
			} catch (error) {
				throw toolError(error);
			}
		},
	});

	const recall = createTool({
		id: "recall",
		description: "Search long-term memory for relevant information, returned as markdown.",
		inputSchema: recallInput,
		outputSchema: recallOutput,
		execute: async ({ query, goal, since, until, limit }) => {
			try {
				return await client.retrieve({ identifier, query, goal, since, until, limit, ...search });
			} catch (error) {
				throw toolError(error);
			}
		},
	});

	return { remember, recall };
}
