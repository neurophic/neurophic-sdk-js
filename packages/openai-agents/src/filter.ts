import type { AgentInputItem, CallModelInputFilter } from "@openai/agents";
import type { Neurophic } from "neurophic";
import { withContext } from "./context";
import type { ContextFilterOptions } from "./types";

export function createContextFilter(
	client: Neurophic,
	options: ContextFilterOptions,
): CallModelInputFilter {
	return async ({ modelData }) => {
		const query = latestUserText(modelData.input);
		if (!query) {
			return modelData;
		}

		const instructions = await withContext(client, {
			...options,
			query,
			instructions: modelData.instructions,
		});

		return { ...modelData, instructions };
	};
}

export function latestUserText(items: AgentInputItem[]): string {
	for (let index = items.length - 1; index >= 0; index -= 1) {
		const item = items[index];
		if (!item || !("role" in item) || item.role !== "user") {
			continue;
		}
		if (typeof item.content === "string") {
			return item.content.trim();
		}
		return item.content
			.map((part) => (part.type === "input_text" ? part.text : ""))
			.join("\n")
			.trim();
	}
	return "";
}
