import { respond } from "@/server/api";
import { listTopics } from "@/server/services/bookmarks";

export async function GET(request: Request) {
  return respond(request, async () => ({ topics: await listTopics() }));
}
