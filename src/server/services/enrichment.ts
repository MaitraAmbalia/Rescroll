import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { asc, eq } from "drizzle-orm";
import type { z } from "zod";
import { getClaude } from "@/server/ai/provider";
import {
  PROMPT_VERSION, enrichmentSchema, enrichmentSystem, questionSchema, questionSystem, sourceBlock,
} from "@/server/ai/prompts/enrich";
import { ApiError } from "@/server/api";
import { getDb, withDbRequest } from "@/server/db";
import { bookmarks, bookmarkTopics, topics } from "@/server/db/schema";
import { updateBookmark } from "./bookmarks";
import { createReviewCard } from "./review";

const MAX_EXCERPT = 12_000;

async function loadSource(id: string, excerpt?: string) {
  return withDbRequest(async () => {
    const db = getDb();
    if (excerpt !== undefined) {
      const [updated] = await db.update(bookmarks).set({ rawText: excerpt }).where(eq(bookmarks.id, id)).returning({ id: bookmarks.id });
      if (!updated) throw new ApiError(404, "Bookmark not found.");
    }
    const [item] = await db.select().from(bookmarks).where(eq(bookmarks.id, id));
    if (!item) throw new ApiError(404, "Bookmark not found.");
    const text = item.rawText?.trim();
    if (!text) throw new ApiError(422, "Add an excerpt from the source first. Claude only reads text you provide.");
    const existing = await db.select({ name: topics.name }).from(topics).orderBy(asc(topics.name)).limit(60);
    const current = await db.select({ name: topics.name }).from(bookmarkTopics)
      .innerJoin(topics, eq(bookmarkTopics.topicId, topics.id)).where(eq(bookmarkTopics.bookmarkId, id));
    return {
      item,
      text: text.slice(0, MAX_EXCERPT),
      topicNames: existing.map(({ name }) => name),
      currentTopics: current.map(({ name }) => name),
    };
  });
}

async function ask<T extends z.ZodType>(system: string, content: string, schema: T): Promise<z.infer<T>> {
  const claude = getClaude();
  if (!claude) throw new ApiError(503, "Claude is turned off. Set AI_PROVIDER=anthropic in .env and restart the app.");
  try {
    const response = await claude.client.beta.messages.parse({
      model: claude.model,
      max_tokens: 16_000,
      system,
      messages: [{ role: "user", content }],
      output_config: { effort: "low", format: betaZodOutputFormat(schema) },
      // Re-runs a safety-classifier decline on Anthropic's recommended fallback model.
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
    });
    // Log IDs and usage only, never source text.
    console.info("Claude request", { id: response.id, model: response.model, usage: response.usage });
    if (response.stop_reason === "refusal") throw new ApiError(422, "Claude declined to process this item.");
    if (response.stop_reason === "max_tokens" || !response.parsed_output) {
      throw new ApiError(502, "Claude returned an incomplete result. Nothing was saved. Try again.");
    }
    return response.parsed_output as z.infer<T>;
  } catch (error) {
    if (error instanceof ApiError) throw error;
    if (error instanceof Anthropic.AuthenticationError || error instanceof Anthropic.PermissionDeniedError) {
      throw new ApiError(502, "Claude rejected the credentials. Check ANTHROPIC_API_KEY in .env.");
    }
    if (error instanceof Anthropic.NotFoundError) {
      throw new ApiError(502, "The configured ANTHROPIC_MODEL is not available to this API key.");
    }
    if (error instanceof Anthropic.RateLimitError) throw new ApiError(429, "Claude is rate limited. Wait a minute and try again.");
    if (error instanceof Anthropic.BadRequestError) throw new ApiError(502, `Claude rejected the request: ${error.message}`);
    if (error instanceof Anthropic.APIError) {
      throw new ApiError(502, "Claude is unavailable right now. Nothing was saved. Try again.");
    }
    throw error;
  }
}

const clip = (value: string, max: number) => value.trim().replace(/\s+/g, " ").slice(0, max);

/** Summarizes a bookmark and suggests topics. Keeps the previous result unless the new one validates. */
export async function enrichBookmark(id: string, excerpt?: string) {
  const source = await loadSource(id, excerpt);
  const existing = source.topicNames.length ? source.topicNames.join(", ") : "none yet";
  const prompt = `Existing topics: ${existing}\n\n${sourceBlock({ ...source.item, text: source.text })}`;
  const result = await ask(enrichmentSystem, prompt, enrichmentSchema);

  const summary = clip(result.summary, 280);
  const takeaway = clip(result.takeaway, 200);
  const suggested = result.topics.map((topic) => clip(topic, 40)).filter(Boolean).slice(0, 3);
  if (!summary || !takeaway || suggested.length === 0) {
    throw new ApiError(502, "Claude returned an empty summary. Nothing was saved. Try again.");
  }

  const model = getClaude()?.model ?? "unknown";
  return withDbRequest(async () => {
    await getDb().update(bookmarks).set({
      summary,
      takeaway,
      title: source.item.title ?? (clip(result.title, 90) || null),
      enrichedAt: new Date(),
      enrichmentModel: `${model} · ${PROMPT_VERSION}`,
    }).where(eq(bookmarks.id, id));
    const fresh = suggested.filter((name) =>
      !source.currentTopics.some((current) => current.toLowerCase() === name.toLowerCase()));
    const bookmark = await updateBookmark(id, { topics: [...source.currentTopics, ...fresh].slice(0, 10) });
    return { bookmark };
  });
}

/** Drafts one review question. The card starts with review disabled. */
export async function draftQuestion(id: string) {
  const source = await loadSource(id);
  const result = await ask(questionSystem, sourceBlock({ ...source.item, text: source.text }), questionSchema);
  const prompt = result.prompt.trim().slice(0, 500);
  const answer = result.answer.trim().slice(0, 4000);
  if (!result.enoughContext || !prompt || !answer) {
    throw new ApiError(422, "This item does not have enough text for a fair question. Add a longer excerpt or write one yourself.");
  }
  return withDbRequest(async () => ({ card: await createReviewCard({ bookmarkId: id, prompt, answer }) }));
}
