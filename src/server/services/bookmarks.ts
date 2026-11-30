import "server-only";
import { and, asc, desc, eq, exists, inArray, sql } from "drizzle-orm";
import { ApiError } from "@/server/api";
import { getDb } from "@/server/db";
import { bookmarks, bookmarkTopics, topics } from "@/server/db/schema";

export const bookmarkStatuses = ["inbox", "learning", "completed", "archived"] as const;
type BookmarkStatus = typeof bookmarkStatuses[number];

export async function listBookmarks(options: {
  status?: BookmarkStatus;
  topicId?: string;
  limit: number;
  offset?: number;
  session?: boolean;
}) {
  const db = getDb();
  const topicFilter = options.topicId ? exists(
    db.select({ topicId: bookmarkTopics.topicId })
      .from(bookmarkTopics)
      .where(and(eq(bookmarkTopics.bookmarkId, bookmarks.id), eq(bookmarkTopics.topicId, options.topicId))),
  ) : undefined;
  const statusFilter = options.session
    ? inArray(bookmarks.status, ["inbox", "learning"])
    : options.status ? eq(bookmarks.status, options.status) : undefined;

  const items = await db.select().from(bookmarks)
    .where(and(statusFilter, topicFilter))
    .orderBy(options.session ? asc(bookmarks.createdAt) : desc(bookmarks.createdAt), asc(bookmarks.id))
    .limit(options.limit)
    .offset(options.offset ?? 0);

  if (items.length === 0) return [];
  const memberships = await db.select({ bookmarkId: bookmarkTopics.bookmarkId, id: topics.id, name: topics.name })
    .from(bookmarkTopics).innerJoin(topics, eq(bookmarkTopics.topicId, topics.id))
    .where(inArray(bookmarkTopics.bookmarkId, items.map(({ id }) => id)))
    .orderBy(asc(topics.name));
  const byBookmark = new Map<string, { id: string; name: string }[]>();
  for (const { bookmarkId, id, name } of memberships) {
    const labels = byBookmark.get(bookmarkId) ?? [];
    labels.push({ id, name });
    byBookmark.set(bookmarkId, labels);
  }
  return items.map((item) => ({ ...item, topics: byBookmark.get(item.id) ?? [] }));
}

export async function listTopics() {
  return getDb().selectDistinct({ id: topics.id, name: topics.name })
    .from(topics).innerJoin(bookmarkTopics, eq(topics.id, bookmarkTopics.topicId))
    .orderBy(asc(topics.name));
}

export async function updateBookmark(id: string, changes: { status?: BookmarkStatus; topics?: string[] }) {
  const db = getDb();
  return db.transaction(async (tx) => {
    const [existing] = await tx.select().from(bookmarks).where(eq(bookmarks.id, id));
    if (!existing) throw new ApiError(404, "Bookmark not found.");

    const status = changes.status ?? existing.status;
    if (status !== existing.status) {
      await tx.update(bookmarks).set({ status }).where(eq(bookmarks.id, id));
    }

    if (changes.topics) {
      await tx.delete(bookmarkTopics).where(eq(bookmarkTopics.bookmarkId, id));
      // Keep the first spelling when the same topic appears with different capitalization.
      const names = new Map<string, string>();
      for (const name of changes.topics) if (!names.has(name.toLowerCase())) names.set(name.toLowerCase(), name);
      for (const name of names.values()) {
        const [match] = await tx.select().from(topics).where(sql`${topics.name} = ${name} COLLATE NOCASE`)
          .orderBy(asc(topics.name)).limit(1);
        const [topic] = match ? [match] : await tx.insert(topics).values({ name }).returning();
        await tx.insert(bookmarkTopics).values({ bookmarkId: id, topicId: topic.id });
      }
    }

    const labels = await tx.select({ id: topics.id, name: topics.name })
      .from(bookmarkTopics).innerJoin(topics, eq(bookmarkTopics.topicId, topics.id))
      .where(eq(bookmarkTopics.bookmarkId, id)).orderBy(asc(topics.name));
    return { ...existing, status, topics: labels };
  });
}
