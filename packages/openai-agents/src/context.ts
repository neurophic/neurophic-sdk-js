import type { Neurophic } from "neurophic";
import type { ContextTemplate, WithContextOptions } from "./types";

export const DEFAULT_TEMPLATE: ContextTemplate = (context, instructions) => {
	const block = `## Context from memory\n${context}`;
	return instructions ? `${instructions}\n\n${block}` : block;
};

export async function withContext(client: Neurophic, options: WithContextOptions): Promise<string> {
	const {
		identifier,
		query,
		instructions,
		template = DEFAULT_TEMPLATE,
		roles,
		sources,
		rerank,
	} = options;

	let result: string;
	try {
		({ result } = await client.context({ identifier, query, roles, sources, rerank }));
	} catch {
		return instructions ?? "";
	}

	if (!result) {
		return instructions ?? "";
	}

	return template(result, instructions);
}
