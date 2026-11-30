import { relations } from "drizzle-orm";
import { index, integer, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";

export const bookmarks = sqliteTable("bookmarks", {
  id: text("id").primaryKey().$defaultFn(() => crypto.randomUUID()),
  url: text("url").notNull(),
  canonicalUrl: text("canonical_url").notNull(),
  title: text("title"),
  source: text("source", { enum: ["manual", "whatsapp", "reddit", "x"] }).notNull().default("manual"),
  rawText: text("raw_text"),
  summary: text("summary"),
  author: text("author"),
  postedAt: integer("posted_at", { mode: "timestamp_ms" }),
  takeaway: text("takeaway"),
  enrichedAt: integer("enriched_at", { mode: "timestamp_ms" }),
  enrichmentModel: text("enrichment_model"),
  status: text("status", { enum: ["inbox", "learning", "completed", "archived"] }).notNull().default("inbox"),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
}, (table) => [uniqueIndex("bookmarks_canonical_url_idx").on(table.canonicalUrl), index("bookmarks_status_idx").on(table.status)]);

export const topics = sqliteTable("topics", {
  id: text("id").primaryKey().$defaultFn(() => crypto.randomUUID()),
  name: text("name").notNull().unique(),
});

export const bookmarkTopics = sqliteTable("bookmark_topics", {
  bookmarkId: text("bookmark_id").notNull().references(() => bookmarks.id, { onDelete: "cascade" }),
  topicId: text("topic_id").notNull().references(() => topics.id, { onDelete: "cascade" }),
}, (table) => [uniqueIndex("bookmark_topics_pair_idx").on(table.bookmarkId, table.topicId), index("bookmark_topics_topic_idx").on(table.topicId)]);

// A bookmark has zero or more review cards. Importing never requires a card.
export const reviewCards = sqliteTable("review_cards", {
  id: text("id").primaryKey().$defaultFn(() => crypto.randomUUID()),
  bookmarkId: text("bookmark_id").notNull().references(() => bookmarks.id, { onDelete: "cascade" }),
  prompt: text("prompt").notNull(),
  answer: text("answer").notNull(),
  enabled: integer("enabled", { mode: "boolean" }).notNull().default(false),
  dueAt: integer("due_at", { mode: "timestamp_ms" }),
}, (table) => [index("review_cards_bookmark_idx").on(table.bookmarkId), index("review_cards_due_idx").on(table.enabled, table.dueAt)]);

export const bookmarkRelations = relations(bookmarks, ({ many }) => ({
  topics: many(bookmarkTopics),
  reviewCards: many(reviewCards),
}));
