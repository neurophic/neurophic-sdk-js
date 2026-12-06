# @neurophic/mastra

[![npm](https://img.shields.io/npm/v/@neurophic/mastra)](https://www.npmjs.com/package/@neurophic/mastra)

Give a [Mastra](https://mastra.ai) agent long-term memory of each user with [Neurophic](https://neurophic.ai): two tools the model can call, and instructions with the relevant memories already in front of the model.

```bash
npm install neurophic @neurophic/mastra @mastra/core zod
```

Node 22.13 or later, the version Mastra needs, and zod 4.

## Tools

```typescript
import { Agent } from "@mastra/core/agent";
import { Neurophic } from "neurophic";
import { createTools } from "@neurophic/mastra";

const client = new Neurophic({ apiKey: process.env.NEUROPHIC_API_KEY });

const agent = new Agent({
  id: "travel-assistant",
  name: "Travel assistant",
  instructions: "Use recall before answering and remember what the user shares.",
  model: "openai/gpt-4o",
  tools: createTools({ client, identifier: "user-123", name: "Ada" }),
});

const result = await agent.generate("Remember that I prefer window seats on long flights.");
```

`createTools` returns `remember` and `recall`, scoped to the identifier you pass; the model never chooses whose memory it reads. `name` is the person's display name, shown in the console.

- **`remember`** takes `content`, the information to remember.
- **`recall`** takes `query`, and optional `goal` to steer ranking, `since` and `until` as ISO 8601 dates, and `limit` per role (1 to 20, default 10). It returns the memories as Markdown.

`search` applies to every `recall` and is set by you, never by the model: `roles` for whose words to return, `sources` to also return the original turns, and `rerank` (`"none"`, `"fast"` or `"thorough"`) for a second ranking stage before the cut.

To serve many users from one agent, let Mastra build the tools per request from its request context:

```typescript
import { RequestContext } from "@mastra/core/request-context";
import { z } from "zod";

const agent = new Agent({
  id: "travel-assistant",
  name: "Travel assistant",
  instructions: "Use recall before answering and remember what the user shares.",
  model: "openai/gpt-4o",
  requestContextSchema: z.object({ userId: z.string() }),
  tools: ({ requestContext }) => createTools({ client, identifier: requestContext.get("userId") }),
});

const requestContext = new RequestContext();
requestContext.set("userId", "user-123");
const result = await agent.generate("What's my usual?", { requestContext });
```

`requestContextSchema` makes Mastra refuse a run with no `userId` before anything happens, and `createTools` refuses an empty identifier either way.

`remember` is queued: the memory is processed in the background, so a `recall` in the same turn will not see it yet.

## Instructions with memory

`withContext` returns the relevant memories as an instructions block. Add it to a call with Mastra's `system` option, so the agent is built once and the memory arrives per message:

```typescript
import { withContext } from "@neurophic/mastra";

const userMessage = "Can you find me a flight to Lisbon next month?";

const result = await agent.generate(userMessage, {
  system: await withContext(client, { identifier: "user-123", query: userMessage }),
});
```

Pass your own `instructions` as well and it returns them with the block appended.

With the default template the instructions become:

```md
You are a travel assistant.

## Context from memory
- Prefers window seats on long flights. (memory)
```

`withContext` takes `query`, optional `instructions` and `template` (a function `(context, instructions) => string`), and the same `roles`, `sources` and `rerank` as `createTools`.

## License

MIT
