import { z } from "zod";
import { readJson, respond } from "@/server/api";
import { rateReviewCard, setReviewEnabled } from "@/server/services/review";

const input = z.union([
  z.strictObject({ enabled: z.boolean() }),
  z.strictObject({ rating: z.enum(["again", "got-it"]) }),
]);

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  return respond(request, async () => {
    const { id } = await params;
    const action = await readJson(request, input);
    const card = "enabled" in action
      ? await setReviewEnabled(id, action.enabled)
      : await rateReviewCard(id, action.rating);
    return { card };
  });
}
