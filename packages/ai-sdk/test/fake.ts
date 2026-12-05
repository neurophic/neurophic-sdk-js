import type { Neurophic } from "neurophic";

type Call = { method: string; args: unknown };

export function fakeClient(
	answers: {
		ingest?: () => Promise<{ id: string; status: string }>;
		context?: () => Promise<{ result: string }>;
		retrieve?: () => Promise<{ result: string }>;
	} = {},
) {
	const calls: Call[] = [];
	const client = {
		ingest: async (args: unknown) => {
			calls.push({ method: "ingest", args });
			return (answers.ingest ?? (async () => ({ id: "mem_1", status: "queued" })))();
		},
		context: async (args: unknown) => {
			calls.push({ method: "context", args });
			return (answers.context ?? (async () => ({ result: "- Prefers oat milk. (memory)" })))();
		},
		retrieve: async (args: unknown) => {
			calls.push({ method: "retrieve", args });
			return (answers.retrieve ?? (async () => ({ result: "## Memories\n\nPrefers oat milk." })))();
		},
	};
	return { client: client as unknown as Neurophic, calls };
}

/** The options the AI SDK passes to a tool's execute. */
export const callOptions = { toolCallId: "call_1", messages: [] };
