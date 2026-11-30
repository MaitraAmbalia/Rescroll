import { z } from "zod";
import { readJson, respondUnlocked } from "@/server/api";
import { enrichBookmark } from "@/server/services/enrichment";

const input = z.strictObject({ excerpt: z.string().trim().min(1).max(20_000).optional() });

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  return respondUnlocked(request, async () => {
    const { id } = await params;
    const { excerpt } = await readJson(request, input);
    return enrichBookmark(id, excerpt);
  });
}
