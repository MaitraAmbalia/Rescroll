import "server-only";
import { ApiError } from "@/server/api";
import { getDb } from "@/server/db";
import { bookmarks } from "@/server/db/schema";
import { canonicalizeUrl, parsePastedLinks, parseWhatsApp, parseXCsv, xPostCandidate, type Candidate, type XPost } from "@/features/imports/parse";

export const importFormats = ["urls", "whatsapp", "x-csv"] as const;

export async function importBookmarks(format: typeof importFormats[number], text: string) {
  const parsed = format === "whatsapp" ? parseWhatsApp(text)
    : format === "x-csv" ? parseXCsv(text)
    : { candidates: parsePastedLinks(text), recognized: true };
  if (!parsed.recognized) {
    throw new ApiError(400, format === "x-csv"
      ? "The CSV needs a url column. Use the file from the X Bookmark Exporter."
      : "No WhatsApp message headers were found in the export.");
  }
  return saveCandidates(parsed.candidates, format === "x-csv" ? "x" : format === "whatsapp" ? "whatsapp" : undefined);
}

/** Imports links that the browser already parsed, such as a chat export too large to upload whole. */
export async function importItems(source: "whatsapp" | "x" | "manual", items: Candidate[]) {
  return saveCandidates(items, source === "manual" ? undefined : source);
}

/** Imports posts sent directly by the browser extension. */
export async function importXPosts(posts: XPost[]) {
  return saveCandidates(posts.map(xPostCandidate), "x");
}

async function saveCandidates(candidates: Candidate[], fixedSource?: "x" | "whatsapp") {
  if (candidates.length > 1000) throw new ApiError(400, "Import up to 1,000 links per request.");

  const rows: (typeof bookmarks.$inferInsert)[] = [];
  let invalid = 0;
  for (const candidate of candidates) {
    const canonicalUrl = canonicalizeUrl(candidate.url);
    if (!canonicalUrl) {
      invalid++;
      continue;
    }
    const domain = new URL(canonicalUrl).hostname.replace(/^www\./, "");
    const source = fixedSource ?? (domain === "x.com" || domain === "twitter.com" ? "x"
      : domain === "redd.it" || domain === "reddit.com" || domain.endsWith(".reddit.com") ? "reddit"
      : "manual");
    rows.push({ ...candidate, canonicalUrl, source });
  }

  const inserted = rows.length === 0 ? 0 : await getDb().transaction(async (tx) => {
    let count = 0;
    for (let start = 0; start < rows.length; start += 100) {
      const batch = await tx.insert(bookmarks).values(rows.slice(start, start + 100))
        .onConflictDoNothing({ target: bookmarks.canonicalUrl })
        .returning({ id: bookmarks.id });
      count += batch.length;
    }
    return count;
  });

  return { added: inserted, duplicates: rows.length - inserted, invalid };
}
