# Development decisions

## 2026-11-30 — Foundation

Context: empty A:\bookmark workspace; short MVP window; no confirmed paid model key.

Changed: added Next.js/TypeScript/Tailwind configuration, feature folders, Drizzle SQLite schema, environment example, server-only database/model helpers, and a scaffold landing page.

Why: one full-stack app reduces setup work; local SQLite avoids a database service; server boundaries keep credentials out of client imports; separate optional review cards enforce the user's decision that every bookmark need not become a question or revision task.

Alternatives deferred: separate Express app, monorepo, hosted database, vector search, queue system, and agent framework. Add them when workload or deployment requirements justify them.

Verification: Node 22.16.0 and npm 10.9.2 detected. The folder was initially empty and not a Git repository. npm registry requests failed with EACCES, including an attempt with a workspace cache. Installation, lockfile generation, lint/typecheck/build, migrations, browser checks, and live provider calls remain pending. No claim of a working full application is made.

Interview points: explain why reading state differs from revision state; why model access is isolated; why a bounded enrichment pipeline is the first step toward an agent; why complexity was deferred to protect delivery time.

## Entry template

Date and change:
Problem and concrete trigger:
Implementation and user-visible behavior:
Reason and alternatives:
Verification and limitations:
Next step:

## 2026-11-30 — Claude API selected

Claude is the provider for summaries, topic suggestions, and optional question generation. Application code owns imports, reading state, and review scheduling. The existing Anthropic adapter is the integration point. The project can start with AI disabled until a key is available.

This update defines the planned workflow and acceptance checks. No live model call was run and no runtime configuration was changed.

## 2026-11-30 - Local backend

Added JSON route handlers over the existing Next.js and Drizzle setup. The database's unique URL index makes repeated imports safe. Import creates bookmarks independently from questions. The feed returns an ordered queue for the frontend to hold during a session. Done persists bookmark status, while Later is local to the session. Manual questions start disabled. Enabling schedules the first review, and ratings use fixed delays without maintaining review history.

The app starts on the loopback address for local use without sign-in. Claude calls and connecting the frontend to these routes remain follow-up work. See [Local backend API](API.md) for the request and response contracts.

Verification: import parser smoke checks and its standalone strict typecheck passed. TypeScript syntax and transpilation passed for the project source. The npm registry connection failed with EACCES, so dependency installation, full lint and typecheck, build, migration generation, and live API tests are pending.

## 2026-11-30 - Mobile learning deck

The home screen now presents five sample bookmarks with a touch-swipe deck, visible action buttons, and keyboard controls. The layout uses bottom navigation on mobile and a sidebar on desktop. Topic art, typography, and colors are shared across the reading and review cards.

Later advances the session. Done advances the session and the daily reading goal, earns 20 XP, and records an active day. Undo reverses the latest action in the current session. Optional review uses its own queue. The sample experience stores progress in the browser and runs without an API key or database.

Verification: the frontend passed targeted TypeScript and ESLint checks. Browser checks covered widths from 320 to 1440 pixels, touch swipes, keyboard shortcuts, undo, reload persistence, the Later filter, answer reveal, both review actions, and goal completion. The workspace registry request was blocked, so the frontend checks used compatible dependencies available on this machine. Full installation and the production build remain unverified.

## 2026-11-30 - Local end-to-end integration

Connected Library imports, the learning deck, and optional review to the local API. SQLite stores bookmarks and questions. The browser stores session state and experience. Applied the initial Drizzle migration with Node's built-in SQLite so the loopback app can run without the separate libSQL runtime driver.

The isolated browser run verified pasted links, duplicate handling, WhatsApp TXT upload, mobile swipes, desktop keyboard input, Done and undo across reload, question creation, review opt-in, answer reveal, and scheduling. HTTP checks also passed for concurrent deduplication, Reddit and X link labeling, topic filtering, invalid input, and both review ratings. The app code passed targeted TypeScript and ESLint checks. The registry remained blocked and the Claude adapter packages were unavailable, so a clean install, full build and live Claude calls were outside the verification.
