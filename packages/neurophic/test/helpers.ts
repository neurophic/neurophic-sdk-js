import { vi } from "vitest";

export type Sent = {
	url: string;
	method: string;
	headers: Record<string, string>;
	body?: unknown;
	signal?: AbortSignal;
};

export function stubFetch(queue: Array<Response | Error>): Sent[] {
	const sent: Sent[] = [];
	vi.stubGlobal(
		"fetch",
		vi.fn(async (input: string | URL, init?: RequestInit) => {
			if (init?.signal?.aborted) {
				throw new DOMException("The operation was aborted.", "AbortError");
			}
			sent.push({
				url: String(input),
				method: init?.method ?? "GET",
				headers: Object.fromEntries(new Headers(init?.headers).entries()),
				body: typeof init?.body === "string" ? JSON.parse(init.body) : undefined,
				signal: init?.signal ?? undefined,
			});
			const next = queue.shift();
			if (!next) throw new Error("No response queued for this request");
			if (next instanceof Error) throw next;
			return next;
		}),
	);
	return sent;
}

export const json = (status: number, body: unknown, headers: Record<string, string> = {}) =>
	new Response(JSON.stringify(body), {
		status,
		headers: { "content-type": "application/json", ...headers },
	});

export const text = (status: number, body: string) => new Response(body, { status });

export const empty = (status: number) => new Response(null, { status });

export const queued = () => json(202, { id: "mem_1", status: "queued" });

export const MEMORY = {
	id: "mem_1",
	content: "Prefers oat milk",
	phase: "long_term",
	createdAt: "2026-09-01T10:00:00.000Z",
};
