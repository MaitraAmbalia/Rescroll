# Roadmap

Four-hour target: import a small real sample, enrich selected items with Claude, and finish a session that remembers which items you completed.

| Time | Build | Acceptance |
| --- | --- | --- |
| 0:00–0:25 | Install dependencies, migrate SQLite, start the app | Home page opens and migration runs cleanly |
| 0:25–1:20 | Paste links and parse one representative WhatsApp TXT export | Accepted, duplicate, and invalid counts are visible after import |
| 1:20–2:15 | Add inbox and finite learning feed | Later advances the session. Done persists after reload. |
| 2:15–3:10 | Wire Claude enrichment using supplied excerpts | Validate summaries and topics on synthetic examples, then enrich selected real items |
| 3:10–4:00 | Verify the full flow and polish | Complete a session on sample data. Add question drafts or gestures if the main flow is stable. |

If an API key or quota is unavailable during the build, finish with real bookmark imports and a manual excerpt flow. Use synthetic fixtures to exercise output validation and mark the live call pending. If the deadline tightens, prioritize manual links, the inbox, and Done/Later.

## After the demo

- Verify more WhatsApp export formats and add Reddit/X adapters after reviewing sample files.
- Add safe public-content extraction, resumable enrichment, and topic merging.
- Add explicit revision enablement, due dates, and review history.
- Add session history and daily targets based on completed items.
- Add search, export and deletion controls, then authentication and ownership before hosted use.

## Demo checklist

- [ ] Import three distinct URLs and a duplicate.
- [ ] Import a representative WhatsApp export and inspect the recorded sources.
- [ ] Enrich a synthetic excerpt with Claude, then verify one selected real item.
- [ ] Run a short session with both Later and Done and reload to verify completion.
- [ ] If questions are available, create a draft and confirm it stays outside the review queue.
- [ ] Run `npm run check` and `npm run build`.
