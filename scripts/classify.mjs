// Bulk-classifies saved bookmarks with Claude through the running app's enrich endpoint,
// so every result goes through the same prompt, validation, and topic reuse as the UI.
//
// Usage (with `npm run dev` running and AI_PROVIDER=anthropic in .env):
//   npm run classify -- --dry-run
//   npm run classify -- --source x --limit 10
//   npm run classify -- --source whatsapp
// Options: --source x|whatsapp|manual, --limit N, --concurrency N (default 2), --redo, --dry-run
import "dotenv/config";
import { DatabaseSync } from "node:sqlite";
import { parseArgs } from "node:util";

const { values } = parseArgs({
  options: {
    source: { type: "string" },
    limit: { type: "string" },
    concurrency: { type: "string", default: "2" },
    redo: { type: "boolean", default: false },
    "dry-run": { type: "boolean", default: false },
    url: { type: "string", default: "http://127.0.0.1:3000" },
  },
});

const db = new DatabaseSync((process.env.DATABASE_URL ?? "file:./data/bookmark.db").replace(/^file:/, ""), { readOnly: true });
const where = ["raw_text IS NOT NULL", "length(trim(raw_text)) > 0"];
const params = [];
if (!values.redo) where.push("enriched_at IS NULL");
if (values.source) { where.push("source = ?"); params.push(values.source); }
const limit = values.limit ? ` LIMIT ${Math.max(1, Number.parseInt(values.limit, 10) || 1)}` : "";
const rows = db.prepare(`SELECT id, source, title FROM bookmarks WHERE ${where.join(" AND ")} ORDER BY created_at${limit}`).all(...params);
db.close();

console.log(`${rows.length} bookmarks to classify${values.source ? ` from ${values.source}` : ""}.`);
if (values["dry-run"] || rows.length === 0) process.exit(0);

const status = await fetch(`${values.url}/api/status`).then((res) => res.json()).catch(() => null);
if (!status) throw new Error(`The app is not reachable at ${values.url}. Start it with npm run dev.`);
if (!status.ai?.enabled) throw new Error("Claude is turned off. Set AI_PROVIDER=anthropic in .env and restart the app.");

const counts = { done: 0, skipped: 0, failed: 0 };
let stop = "";
let next = 0;

async function worker() {
  while (!stop && next < rows.length) {
    const row = rows[next++];
    const res = await fetch(`${values.url}/api/bookmarks/${row.id}/enrich`, {
      method: "POST", headers: { "content-type": "application/json" }, body: "{}",
    });
    const body = await res.json().catch(() => ({}));
    const label = (row.title ?? row.id).slice(0, 70);
    if (res.ok) {
      counts.done++;
      const topics = body.bookmark?.topics?.map((topic) => topic.name ?? topic).join(", ") ?? "";
      console.log(`[${counts.done + counts.skipped + counts.failed}/${rows.length}] ${label} -> ${topics}`);
    } else if (res.status === 422) {
      counts.skipped++;
      console.log(`skipped: ${label} (${body.error})`);
    } else {
      counts.failed++;
      console.log(`failed: ${label} (${res.status} ${body.error})`);
      // Credentials, model access, and rate limits affect every request, so stop early.
      if (res.status === 503 || res.status === 429 || /credentials|ANTHROPIC_MODEL/.test(body.error ?? "")) stop = body.error;
    }
  }
}

const concurrency = Math.min(5, Math.max(1, Number.parseInt(values.concurrency, 10) || 1));
await Promise.all(Array.from({ length: concurrency }, worker));
console.log(`Classified ${counts.done}, skipped ${counts.skipped}, failed ${counts.failed}.`);
if (stop) {
  console.log(`Stopped early: ${stop} Run the same command again to continue where it left off.`);
  process.exitCode = 1;
}
