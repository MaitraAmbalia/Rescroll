# Local backend API

Start the app using the [local setup](../README.md#local-setup). The API runs at `http://127.0.0.1:3000/api` and uses the configured SQLite file. Send JSON with `Content-Type: application/json` for writes. Dates in responses are ISO 8601 strings.

| Method and path | Input | Result |
| --- | --- | --- |
| `POST /api/imports` | `{ "format": "urls", "text": "https://example.com" }`. Use `whatsapp` for a WhatsApp TXT export or `x-csv` for the X Bookmark Exporter CSV. See [Import formats](#import-formats) for parsed items and direct X posts. | `{ added, duplicates, invalid }` |
| `GET /api/bookmarks` | Optional `status`, `topicId`, `limit` (1–100), and `offset`. | `{ bookmarks }` in newest-first order, with topic labels. |
| `POST /api/bookmarks/:id/enrich` | `{}`, or `{ "excerpt": "..." }` to save new source text first. Requires `AI_PROVIDER=anthropic`. | `{ bookmark }` with `summary`, `takeaway`, merged topics, `enrichedAt`, and `enrichmentModel`. HTTP 422 when there is no saved text. |
| `POST /api/bookmarks/:id/question` | `{}`. Requires `AI_PROVIDER=anthropic`. | HTTP 201 with `{ card }`, review disabled. HTTP 422 when the text is too thin for a fair question. |
| `GET /api/status` | — | `{ ai: { enabled, model } }` |
| `PATCH /api/bookmarks/:id` | `{ "status": "completed" }`, `{ "topics": ["Networking"] }`, or both. An empty topics array removes memberships. | `{ bookmark }` |
| `GET /api/topics` | — | `{ topics }` containing labels assigned to at least one bookmark. |
| `GET /api/feed` | Optional `target` (1–30, default 5) and `topicId`. | `{ target, bookmarks }` with the oldest eligible bookmarks first. |
| `POST /api/review-cards` | `{ "bookmarkId": "...", "prompt": "...", "answer": "..." }` | HTTP 201 with `{ card }`. Review starts disabled. |
| `GET /api/review-cards` | Optional `bookmarkId`, `due=true`, and `limit` (1–100). | `{ cards }`, including answers for the frontend to reveal. |
| `PATCH /api/review-cards/:id` | `{ "enabled": true }`, `{ "enabled": false }`, or `{ "rating": "again" }` / `{ "rating": "got-it" }`. | `{ card }`. Enabling makes a new draft immediately due. Again waits 10 minutes. Got it waits 24 hours. |

Bookmark status values are `inbox`, `learning`, `completed`, and `archived`. Keep the feed response as the session queue. Done updates the bookmark to `completed`. Later advances the queue locally, leaving the bookmark eligible.

Paste one HTTP(S) URL per line. Pasted Reddit and X links are labeled by domain. The WhatsApp parser recognizes common timestamp prefixes and keeps surrounding text from link-bearing messages, including continuation lines. Text-only messages are skipped. An unrecognized export returns HTTP 400. Imports accept up to 1,000 candidate links and a 1 MiB JSON body, including JSON encoding. Canonical URLs remove common tracking parameters for deduplication. The original URL is saved for navigation.

## Import formats

| Body | Use |
| --- | --- |
| `{ "format": "urls" \| "whatsapp" \| "x-csv", "text": "..." }` | Raw text parsed on the server. Limited by the 1 MiB body. |
| `{ "format": "items", "source": "whatsapp" \| "x" \| "manual", "items": [{ "url", "rawText?", "title?", "author?", "postedAt?" }] }` | Links already parsed in the browser. The Library uses this for chat HTML exports and X CSVs, in batches of up to 500 items. `postedAt` is an ISO 8601 date with an offset. |
| `{ "format": "x", "posts": [{ "url", "text?", "author?", "postedAt?" }] }` | Posts sent directly by the browser extension. |

Each request accepts up to 1,000 items. The import route also answers CORS preflight requests from browser-extension origins (`chrome-extension://`, `moz-extension://`, `safari-web-extension://`), so an extension can post to `http://127.0.0.1:3000/api/imports`. Ordinary websites remain blocked. Other routes accept same-origin requests only.

The chat HTML parser reads Telegram Desktop exports, including WhatsApp chats imported into Telegram. It keeps each message's date and text around the link. When a link is posted alone, it uses the same sender's next message within ten minutes as context. Links inside pasted HTML or script code are skipped. Sender names group neighbouring messages and are never stored. YouTube `si`, `pp`, and `feature` parameters and X `s`, `t`, and `ref_src` parameters are removed when deduplicating.

## Errors

Invalid JSON or field values return HTTP 400. Missing bookmark or card IDs return HTTP 404. Rating a disabled or future card returns HTTP 409. Claude routes return HTTP 503 when AI is turned off, 429 when rate limited, and 502 for credential, model, or service failures; nothing is saved when a Claude call fails. Errors include a human-readable `error` field and validation failures can include `issues`.

## Quick smoke test

```powershell
$base = 'http://127.0.0.1:3000/api'
$inputJson = @{ format = 'urls'; text = "https://example.com/bookmark`nhttps://example.com/bookmark?utm_source=smoke-test" } | ConvertTo-Json
Invoke-RestMethod "$base/imports" -Method Post -ContentType 'application/json' -Body $inputJson
Invoke-RestMethod "$base/feed?target=5" | ConvertTo-Json -Depth 5
```
