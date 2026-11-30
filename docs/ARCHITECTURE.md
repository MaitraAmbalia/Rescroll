# Architecture

The first version is a local, single-user Next.js application. Feature modules own their UI and input types. Route handlers or server actions validate requests and delegate to services. Services own writes and decide when to call Claude.

| Workflow | Application responsibility | Claude responsibility |
| --- | --- | --- |
| Import | Parse, validate, normalize URLs, deduplicate, and save | None |
| Extract | Identify usable text and track its provenance | None for the first version |
| Enrich | Select excerpts, validate results, and persist them | Draft a summary, learning takeaway, and topic suggestions |
| Build session | Filter by topic and create a finite ordered queue | None |
| Make a question | Accept an explicit request and save a disabled draft | Generate a grounded question and answer |
| Review | Reveal the answer, record a rating, and update due time | None |

## Import and source boundaries

Start with newline-separated URLs and WhatsApp TXT. Parse message boundaries, preserve useful surrounding text for link-bearing messages, and show an import report with counts. Use the unique canonical URL as the database-level deduplication guard, including when two import requests overlap. Keep the original source URL for navigation. Choose normalization rules conservatively so query parameters that identify content survive.

WhatsApp messages without URLs need a separate source-item representation before becoming standalone cards. For Reddit and X, begin with pasted links. Implement export adapters after inspecting sample formats and confirming what the exports actually contain. Each adapter should emit the same candidate shape so persistence stays shared.

User-provided excerpts offer the quickest path to grounded summaries. A URL-only item stays readable as a link. If public fetching is added, isolate it in a server service with bounded size, time, redirects, and destination validation. Track which text actually reached the model and label unavailable sources.

## Persistence

| Entity | Scaffold | Planned extension |
| --- | --- | --- |
| Bookmark | Original URL, unique canonical URL, source, optional raw text and summary, reading state | Learning takeaway, enrichment status, and provenance |
| Topic and bookmark topic | Many-to-many topic membership | Resolve proposed labels to existing topics before creating new ones |
| Review card | Prompt, answer, bookmark, enabled flag defaulting to false, nullable due time | Review outcomes and scheduling history |
| Session | No table yet | Start with an in-memory queue and persisted bookmark state. Add session records when history is needed. |

Use transactions for multi-row changes such as saving enrichment and topic links together. Derive progress from committed actions. The reading model currently offers `inbox`, `learning`, `completed`, and `archived`. For the first session implementation, Later advances the queue and leaves an otherwise eligible item available for a future session. Done persists `completed`. Disable repeated actions while a save is pending and show a retry option on failure.

## Feed and revision

For a five-item session, select up to five eligible bookmarks and keep that snapshot stable while navigating. Show processed items separately from completed items so Later can advance the session without earning completion. The final screen shows Done and Later counts and offers a return to the inbox.

A question draft belongs to one bookmark. Generating it leaves review disabled. Enabling review sets a due date when scheduling exists. A due queue requires both an enabled card and a due time at or before now. Reveal the answer before recording Again or Got it. Add an actual schedule and review history before describing it as spaced repetition.

## What to test

Use representative chat-export fixtures without personal content. Verify multiline messages, repeated links, invalid input, and empty imports. Verify that a failed Claude request keeps the bookmark accessible. Reload after Done to check persistence. Check that a draft question stays out of review until enabled. Verify every gesture action through visible controls as well.

See [Claude integration](CLAUDE.md) for the model contract and [Roadmap](ROADMAP.md) for implementation order.
