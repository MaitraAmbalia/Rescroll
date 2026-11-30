import "server-only";
import { and, asc, eq, lte, sql } from "drizzle-orm";
import { ApiError } from "@/server/api";
import { getDb } from "@/server/db";
import { bookmarks, reviewCards } from "@/server/db/schema";

export async function listReviewCards(options: { bookmarkId?: string; due?: boolean; limit: number }) {
  const { bookmarkId, due, limit } = options;
  return getDb().select().from(reviewCards).where(and(
    bookmarkId ? eq(reviewCards.bookmarkId, bookmarkId) : undefined,
    due ? and(eq(reviewCards.enabled, true), lte(reviewCards.dueAt, new Date())) : undefined,
  )).orderBy(asc(reviewCards.dueAt), asc(reviewCards.id)).limit(limit);
}

export async function createReviewCard(input: { bookmarkId: string; prompt: string; answer: string }) {
  return getDb().transaction(async (tx) => {
    const [bookmark] = await tx.select({ id: bookmarks.id }).from(bookmarks).where(eq(bookmarks.id, input.bookmarkId));
    if (!bookmark) throw new ApiError(404, "Bookmark not found.");

    const [card] = await tx.insert(reviewCards).values(input).returning();
    return card;
  });
}

export async function setReviewEnabled(id: string, enabled: boolean) {
  const [card] = await getDb().update(reviewCards).set({
    enabled,
    dueAt: enabled ? sql`coalesce(${reviewCards.dueAt}, ${Date.now()})` : null,
  }).where(eq(reviewCards.id, id)).returning();
  if (!card) throw new ApiError(404, "Question not found.");
  return card;
}

export async function rateReviewCard(id: string, rating: "again" | "got-it") {
  const db = getDb();
  const now = new Date();
  const interval = rating === "again" ? 10 * 60_000 : 24 * 60 * 60_000;
  const [card] = await db.update(reviewCards).set({ dueAt: new Date(now.getTime() + interval) })
    .where(and(eq(reviewCards.id, id), eq(reviewCards.enabled, true), lte(reviewCards.dueAt, now)))
    .returning();
  if (card) return card;

  const [existing] = await db.select({ id: reviewCards.id }).from(reviewCards).where(eq(reviewCards.id, id));
  if (!existing) throw new ApiError(404, "Question not found.");
  throw new ApiError(409, "This question is not due for review.");
}
