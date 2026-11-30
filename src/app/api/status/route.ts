import { respondUnlocked } from "@/server/api";
import { aiStatus } from "@/server/ai/provider";

export async function GET(request: Request) {
  return respondUnlocked(request, async () => ({ ai: aiStatus() }));
}
