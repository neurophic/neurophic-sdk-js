# @neurophic/openai-agents

[OpenAI Agents SDK](https://openai.github.io/openai-agents-js/) tools and context for [Neurophic](https://neurophic.ai) memory.

## Installation

```bash
npm install neurophic @neurophic/openai-agents @openai/agents zod
```

Requires Node 22+, the runtime the Agents SDK needs.

## Usage

```typescript
import { Agent, run } from "@openai/agents";
import { createTools } from "@neurophic/openai-agents";
import { Neurophic } from "neurophic";

const client = new Neurophic({ apiKey: "nph_xxx" });
const { remember, recall } = createTools({
  client,
  identifier: "user-123",
  search: { roles: ["user", "assistant"], sources: true, rerank: "fast" },
});

const agent = new Agent({
  name: "Travel assistant",
  instructions: "Use recall before answering and remember what the user shares.",
  tools: [remember, recall],
});

const result = await run(agent, "Remember that I prefer window seats on long flights.");
```

## Tools

### `remember`

Stores information in long-term memory.

Parameters:
- `content` (string) — The information to remember

### `recall`

Searches long-term memory for relevant information, returned as markdown.

Parameters:
- `query` (string) — What to search for
- `goal` (string or null) — Current goal, used to rank relevance
- `since` (string or null) — ISO 8601 date; only memories after it
- `until` (string or null) — ISO 8601 date; only memories before it
- `limit` (number or null) — Max results per role (1-20, default 10)

Optional parameters are nullable rather than optional because the Agents SDK uses strict tool schemas, which require every field to be present.

`createTools` also takes `search`, applied to every `recall` call:

- `roles` — whose words to return; the person's own by default, add `"assistant"` for what your agent said
- `sources` — also return the original turns, each once
- `rerank` — `"fast"` or `"thorough"`, a second ranking stage before the cut

If a memory call fails, the model is told that memory is unavailable and the run carries on.

## createContextFilter

Puts the memories relevant to the latest user message in front of the model on every turn, with no tool call. It is a `callModelInputFilter`: pass it to `run()` or to a `Runner`.

```typescript
import { Agent, run } from "@openai/agents";
import { createContextFilter } from "@neurophic/openai-agents";

const agent = new Agent({
  name: "Travel assistant",
  instructions: "You are a travel assistant.",
});

const result = await run(agent, "Can you find me a flight to Lisbon next month?", {
  callModelInputFilter: createContextFilter(client, { identifier: "user-123" }),
});
```

Takes `identifier`, an optional `template`, and the same `roles`, `sources` and `rerank` as above. Turns with no user message, and turns where memory is empty or unavailable, reach the model unchanged.

## withContext

Returns instructions with the relevant memories appended, for when you build the instructions yourself.

```typescript
import { withContext } from "@neurophic/openai-agents";

const instructions = await withContext(client, {
  identifier: "user-123",
  query: userMessage,
  instructions: "You are a travel assistant.",
  sources: true,
});
```

With the default template the result is:

```md
You are a travel assistant.

## Context from memory
- Prefers window seats on long flights. (memory)
```

## License

MIT
