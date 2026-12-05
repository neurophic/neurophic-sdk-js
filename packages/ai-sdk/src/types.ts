import type { Tool } from "ai";
import type {
	IngestResponse,
	MemoryRole,
	Neurophic,
	RerankMode,
	RetrieveResponse,
} from "neurophic";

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

export interface WithContextOptions extends SearchOptions {
	identifier: string;
	query: string;
	instructions?: string;
	template?: (context: string, instructions?: string) => string;
}

export interface RememberInput {
	content: string;
}

export interface RememberOutput extends IngestResponse {
	success: true;
}

export interface RecallInput {
	query: string;
	goal?: string;
	since?: string;
	until?: string;
	limit?: number;
}

export type NeurophicTools = {
	remember: Tool<RememberInput, RememberOutput>;
	recall: Tool<RecallInput, RetrieveResponse>;
};
