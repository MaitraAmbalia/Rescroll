import { z } from "zod";
import { readJson, respond } from "@/server/api";
import { bookmarkStatuses, updateBookmark } from "@/server/services/bookmarks";

const input = z.strictObject({
  status: z.enum(bookmarkStatuses).optional(),
  topics: z.array(z.string().trim().min(1).max(60)).max(10).optional(),
}).refine(({ status, topics }) => status !== undefined || topics !== undefined, "Provide a status or topics.");

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  return respond(request, async () => {
    const { id } = await params;
    const changes = await readJson(request, input);
    return { bookmark: await updateBookmark(id, changes) };
  });
}
