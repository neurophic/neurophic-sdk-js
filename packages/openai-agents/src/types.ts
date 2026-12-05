import type { MemoryRole, Neurophic, RerankMode } from "neurophic";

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

export interface ContextFilterOptions extends SearchOptions {
	identifier: string;
	template?: ContextTemplate;
}
