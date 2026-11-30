import { z } from "zod";
import { readJson, respondUnlocked } from "@/server/api";
import { draftQuestion } from "@/server/services/enrichment";

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  return respondUnlocked(request, async () => {
    const { id } = await params;
    await readJson(request, z.strictObject({}));
    return draftQuestion(id);
  }, 201);
}
