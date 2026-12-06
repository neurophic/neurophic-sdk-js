import type { Tool } from "@mastra/core/tools";
import type { MemoryRole, Neurophic, RerankMode } from "neurophic";
import type { z } from "zod";
import type { recallInput, recallOutput, rememberInput, rememberOutput } from "./schemas";

export interface SearchOptions {
	roles?: MemoryRole[];
	sources?: boolean;
	rerank?: RerankMode;
}

export interface NeurophicToolOptions {
	client: Neurophic;
	identifier: string;
	name?: string;
	search?: SearchOptions;
}

export type ContextTemplate = (context: string, instructions?: string) => string;

export interface WithContextOptions extends SearchOptions {
	identifier: string;
	query: string;
	instructions?: string;
	template?: ContextTemplate;
}

export type RememberInput = z.infer<typeof rememberInput>;
export type RememberOutput = z.infer<typeof rememberOutput>;
export type RecallInput = z.infer<typeof recallInput>;
export type RecallOutput = z.infer<typeof recallOutput>;

export type NeurophicTools = {
	remember: Tool<RememberInput, RememberOutput>;
	recall: Tool<RecallInput, RecallOutput>;
};
