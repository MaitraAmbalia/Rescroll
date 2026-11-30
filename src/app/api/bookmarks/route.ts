import { z } from "zod";
import { respond } from "@/server/api";
import { bookmarkStatuses, listBookmarks } from "@/server/services/bookmarks";

const filters = z.object({
  status: z.enum(bookmarkStatuses).optional(),
  topicId: z.string().min(1).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(50),
  offset: z.coerce.number().int().min(0).max(Number.MAX_SAFE_INTEGER).default(0),
});

export async function GET(request: Request) {
  return respond(request, async () => {
    const options = filters.parse(Object.fromEntries(new URL(request.url).searchParams));
    return { bookmarks: await listBookmarks(options) };
  });
}
