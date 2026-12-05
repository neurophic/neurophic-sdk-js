import type { Neurophic } from "neurophic";
import type { WithContextOptions } from "./types";

const DEFAULT_TEMPLATE = (context: string, instructions?: string) => {
	const contextBlock = `## Context from memory\n${context}`;
	return instructions ? `${instructions}\n\n${contextBlock}` : contextBlock;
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
