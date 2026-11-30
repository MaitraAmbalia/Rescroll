# Local backend API

Start the app using the [local setup](../README.md#local-setup). The API runs at `http://127.0.0.1:3000/api` and uses the configured SQLite file. Send JSON with `Content-Type: application/json` for writes. Dates in responses are ISO 8601 strings.

| Method and path | Input | Result |
| --- | --- | --- |
| `POST /api/imports` | `{ "format": "urls", "text": "https://example.com" }`. Use `whatsapp` for the contents of a WhatsApp TXT export. | `{ added, duplicates, invalid }` |
| `GET /api/bookmarks` | Optional `status`, `topicId`, `limit` (1–100), and `offset`. | `{ bookmarks }` in newest-first order, with topic labels. |
| `PATCH /api/bookmarks/:id` | `{ "status": "completed" }`, `{ "topics": ["Networking"] }`, or both. An empty topics array removes memberships. | `{ bookmark }` |
| `GET /api/topics` | — | `{ topics }` containing labels assigned to at least one bookmark. |
| `GET /api/feed` | Optional `target` (1–30, default 5) and `topicId`. | `{ target, bookmarks }` with the oldest eligible bookmarks first. |
| `POST /api/review-cards` | `{ "bookmarkId": "...", "prompt": "...", "answer": "..." }` | HTTP 201 with `{ card }`. Review starts disabled. |
| `GET /api/review-cards` | Optional `bookmarkId`, `due=true`, and `limit` (1–100). | `{ cards }`, including answers for the frontend to reveal. |
| `PATCH /api/review-cards/:id` | `{ "enabled": true }`, `{ "enabled": false }`, or `{ "rating": "again" }` / `{ "rating": "got-it" }`. | `{ card }`. Enabling makes a new draft immediately due. Again waits 10 minutes. Got it waits 24 hours. |

Bookmark status values are `inbox`, `learning`, `completed`, and `archived`. Keep the feed response as the session queue. Done updates the bookmark to `completed`. Later advances the queue locally, leaving the bookmark eligible.

Paste one HTTP(S) URL per line. Pasted Reddit and X links are labeled by domain. The WhatsApp parser recognizes common timestamp prefixes and keeps surrounding text from link-bearing messages, including continuation lines. Text-only messages are skipped. An unrecognized export returns HTTP 400. Imports accept up to 1,000 candidate links and a 1 MiB JSON body, including JSON encoding. Canonical URLs remove common tracking parameters for deduplication. The original URL is saved for navigation.

Invalid JSON or field values return HTTP 400. Missing bookmark or card IDs return HTTP 404. Rating a disabled or future card returns HTTP 409. Errors include a human-readable `error` field and validation failures can include `issues`.

## Quick smoke test

```powershell
$base = 'http://127.0.0.1:3000/api'
$inputJson = @{ format = 'urls'; text = "https://example.com/bookmark`nhttps://example.com/bookmark?utm_source=smoke-test" } | ConvertTo-Json
Invoke-RestMethod "$base/imports" -Method Post -ContentType 'application/json' -Body $inputJson
Invoke-RestMethod "$base/feed?target=5" | ConvertTo-Json -Depth 5
```
