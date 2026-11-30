import { z } from "zod";
import { respond } from "@/server/api";
import { listBookmarks } from "@/server/services/bookmarks";

const filters = z.object({
  target: z.coerce.number().int().min(1).max(30).default(5),
  topicId: z.string().min(1).optional(),
});

export async function GET(request: Request) {
  return respond(request, async () => {
    const { target, topicId } = filters.parse(Object.fromEntries(new URL(request.url).searchParams));
    return { target, bookmarks: await listBookmarks({ topicId, limit: target, session: true }) };
  });
}
