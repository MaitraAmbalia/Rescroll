import { z } from "zod";
import { readJson, respond } from "@/server/api";
import { createReviewCard, listReviewCards } from "@/server/services/review";

const input = z.strictObject({
  bookmarkId: z.string().min(1),
  prompt: z.string().trim().min(1).max(500),
  answer: z.string().trim().min(1).max(4000),
});

const filters = z.object({
  bookmarkId: z.string().min(1).optional(),
  due: z.enum(["true", "false"]).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(50),
});

export async function GET(request: Request) {
  return respond(request, async () => {
    const options = filters.parse(Object.fromEntries(new URL(request.url).searchParams));
    return { cards: await listReviewCards({ ...options, due: options.due === "true" }) };
  });
}

export async function POST(request: Request) {
  return respond(request, async () => ({ card: await createReviewCard(await readJson(request, input)) }), 201);
}
