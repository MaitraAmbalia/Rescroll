# Bookmark

Bookmark turns saved links and useful chat excerpts into a personal learning inbox. Import the material you already save, discover what it might teach, and work through a short session with a clear stopping point.

## What we are building

| Stage | Experience |
| --- | --- |
| Import | Paste URLs or choose a WhatsApp text export. See what was added, skipped as a duplicate, or rejected. |
| Organize | Open the inbox, browse topics, and see a short takeaway when a source has enough content for Claude to analyze. |
| Learn | Pick a topic and a small target, such as five bookmarks. Open the source, mark the item Done, or choose Later. |
| Revise | Generate a question when useful. Enable review separately for questions you want to see again. |
| Finish | See what you completed and what you left for later. |

The first version uses text and link cards. Bookmarks can have zero questions, and questions can exist without a review schedule. Swipe left for **Later** or right for **Done** in the feed. After revealing a review answer, swipe left for **Again** or right for **Got it**. The buttons and arrow keys perform the same actions.

## Implementation status

Open Library to paste links, upload a WhatsApp TXT export, choose the `messages*.html` files from a chat HTML export (Telegram, or WhatsApp imported into Telegram), or import an X bookmarks CSV. Chat HTML and CSV files are parsed in the browser and sent in batches, so large exports work. The app saves imports to the local SQLite database, deduplicates URLs, and queues up to five eligible bookmarks. Swipe left for Later or right for Done. Done persists the bookmark status and earns 20 XP. Undo restores the latest decision in the current session. The Library shows deferred bookmarks and lets you save questions and enable review individually.

Bookmark status, questions, and review dates are kept in SQLite. The session, Later filter, XP, and streak are stored in the current browser. The sample deck is available from an empty library. With Claude turned on, each bookmark's **Questions** panel can summarize saved text into a summary, takeaway, and topics, and draft a review question that starts disabled.

## Stack

| Layer | Choice | Why |
| --- | --- | --- |
| App and backend | Next.js App Router, React, TypeScript | One app and shared types for the first build |
| UI | Tailwind CSS and Lucide | Shared styles and simple controls |
| Data | SQLite via Node and Drizzle | Local persistence with a versioned schema |
| Validation | Zod | Check user input, configuration, and model output |
| AI | Claude API through the official Anthropic TypeScript SDK, with structured outputs | Summarize excerpts, suggest topics, and generate optional questions |
| Tooling | npm and ESLint | Repeatable installs and checks |

Claude is the selected model provider. Parsing, URL validation, deduplication, progress, and scheduling use application code. The local reading and review APIs run with AI disabled.

## Local setup

Use Node 22.16+ in the 22.x line or Node 24+. From the project root in PowerShell:

```powershell
npm install
if (-not (Test-Path .env)) { Copy-Item .env.example .env }
npm run db:migrate
npm run dev
```

Open [127.0.0.1:3000](http://127.0.0.1:3000). The development and production start scripts bind to this loopback address for single-user local use. Keep generated migrations and the npm lockfile in version control. Once the lockfile exists, use `npm ci` for clean installs and `npm run db:migrate` to apply existing migrations. Run `db:generate` when the schema changes.

```powershell
npm run check
npm run build
```

`npm run db:studio` opens the local database editor. Keep exports under `data/` and credentials in the ignored `.env` file.

## Export X bookmarks

Use the [X Bookmark Exporter](extensions/x-bookmark-exporter/README.md) to save the posts from your signed-in X Bookmarks tab as a CSV.

## Configure Claude

Set these keys in `.env` when you want to exercise AI features:

```dotenv
AI_PROVIDER=anthropic
ANTHROPIC_API_KEY=
ANTHROPIC_MODEL=claude-opus-5-5
```

Restart the app after changing `.env`. Leave `ANTHROPIC_API_KEY` empty if you have signed in with `ant auth login`. Leave `AI_PROVIDER=none` to run without API calls; import, learning, and review never call Claude. Requests opt into server-side fallback, so a safety-classifier decline is retried on Anthropic's recommended fallback model. Only saved text is sent, never whole exports or sender names. See [Claude integration](docs/CLAUDE.md) for request design, costs, and failure handling.

To summarize and classify every bookmark that has saved text, keep `npm run dev` running and use:

```powershell
npm run classify -- --dry-run             # count what would be sent
npm run classify -- --source x --limit 5  # try a few first
npm run classify                          # everything not yet classified
```

The script calls the same enrich endpoint as the Library, skips items already classified, and stops on credential or rate-limit errors. Bare links without text are skipped because Claude only reads text you saved.

## Project map

| Path | Responsibility |
| --- | --- |
| `src/app/` | Pages, layouts, and API route handlers |
| `src/components/` | Shared UI and layout components |
| `src/features/imports/` | Import UI and source parsers |
| `src/features/bookmarks/` | Inbox, filters, and bookmark cards |
| `src/features/feed/` | Session selection, queue, and controls |
| `src/features/revision/` | Question creation and review UI |
| `src/server/services/` | Workflows coordinating storage and Claude |
| `src/server/db/` | Schema and connection |
| `src/server/ai/` | Claude client, prompts, and output schemas |
| `data/` | Local database and private exports |
| `docs/` | Reference guides and development decisions |

Read [Architecture](docs/ARCHITECTURE.md) for data and feature flows, [Roadmap](docs/ROADMAP.md) for the four-hour build plan, and [Development decisions](docs/DEVELOPMENT.md) for the rationale and verification record. Update these files when the plan changes or a feature is verified.
