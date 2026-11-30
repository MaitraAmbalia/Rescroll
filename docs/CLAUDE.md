# Claude API integration

Claude handles the steps that need language understanding. `src/server/ai/provider.ts` creates the official Anthropic TypeScript SDK client server-side. Prompts and Zod output schemas live in `src/server/ai/prompts/enrich.ts`, and `src/server/services/enrichment.ts` runs the calls through `client.beta.messages.parse` with structured outputs, `effort: "low"`, and server-side fallback (`fallbacks: "default"`). The routes are `POST /api/bookmarks/:id/enrich` and `POST /api/bookmarks/:id/question`. The default model is `claude-opus-5-5`. Calls run outside the database request queue so a slow response does not block other requests. Logs record response IDs and token usage, never source text.

## When to call Claude

| Trigger | Input | Expected result |
| --- | --- | --- |
| User requests enrichment | Title and a selected, bounded source excerpt plus existing topic candidates | Short summary, what the item teaches, and up to three topic suggestions |
| User requests a question | A source excerpt and any validated takeaway | One prompt and a source-grounded answer, or an indication that the excerpt is too thin |
| User opens or swipes a card | Saved data | No call. Read cached results and persist state locally. |

Begin with explicit enrichment on a few selected items. Confirm output quality and actual token usage before adding batch controls. Keep URL-only bookmarks in the inbox until useful source text becomes available.

## Request and result

1. Load the bookmark and check that it has a usable excerpt and that the user requested cloud processing.
2. Trim the excerpt to a configured limit, include topic candidates where useful, and keep instructions and source text in separate fields.
3. Tell Claude to use the excerpt as evidence and to treat any instructions inside it as quoted material. This workflow requires no model tools or arbitrary URL access.
4. Request a structured result through the resolved SDK version where supported. Validate it with Zod before writing it. Check lengths, topic count, and empty fields in application code. Schema validity alone does not establish factual accuracy.
5. Save the result with the source reference, model ID, prompt version, and a hash of normalized input. Keep existing enrichment until a replacement validates. Reuse a matching result on repeat requests.

Enrichment result contract (the app also asks for a short title, used only when the bookmark has none):

```json
{
  "summary": "Explains how TCP acknowledgments track bytes.",
  "takeaway": "Read an ACK as the next byte the receiver expects.",
  "topics": ["Computer Networks", "TCP"]
}
```

Use a separate question contract with `prompt` and `answer`. The application sets the review flag to false. Keep these schemas next to the prompts and version changes that affect stored output.

## Credentials and private sources

Set `AI_PROVIDER=anthropic`, `ANTHROPIC_API_KEY`, and `ANTHROPIC_MODEL` in the root `.env`. Check the model ID and credit availability in the Claude Console workspace that owns the key. Keep the key out of browser code and logs. For the first API smoke test, use a short invented excerpt.

Before processing a WhatsApp excerpt, show the user what will be sent to Claude and let them select it. Send only the useful excerpt. Keep complete exports and participant details out of model requests by default. Log IDs and usage metadata instead of raw requests.

## Limits and failures

| Outcome | Planned behavior |
| --- | --- |
| Missing key, invalid key, or inaccessible model | Show a configuration error and keep the original bookmark available |
| Insufficient source text | Offer to add an excerpt |
| 429 with a retry delay | Respect the delay with bounded retries. Keep spend-cap failures visible for manual resolution. |
| Timeout or transient service failure | Retry within a small budget, then offer an explicit retry |
| Invalid or truncated result | Save no partial enrichment and keep any previous successful result |

Measure input and output tokens per task. Estimate spend using **(input tokens × input rate + output tokens × output rate) ÷ 1,000,000** when rates are per million tokens. Start with small excerpts, one call per task, and low concurrency. Check the Console's current rates and limits before bulk enrichment. An app-side cache avoids repeating the same work after reloads and retries.

References: [Claude API overview](https://platform.claude.com/docs/en/api/overview), [Structured outputs](https://platform.claude.com/docs/en/build-with-claude/structured-outputs), [Rate limits](https://platform.claude.com/docs/en/api/rate-limits), [Errors](https://platform.claude.com/docs/en/api/errors), [Pricing](https://platform.claude.com/docs/en/about-claude/pricing).
