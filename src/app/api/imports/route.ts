import { z } from "zod";
import { extensionCors, readJson, respond } from "@/server/api";
import { importBookmarks, importFormats, importItems, importXPosts } from "@/server/services/imports";

const optionalDate = z.iso.datetime({ offset: true }).nullish().transform((value) => value ? new Date(value) : null);

const input = z.discriminatedUnion("format", [
  z.object({ format: z.enum(importFormats), text: z.string().trim().min(1) }),
  // Links parsed in the browser: chat HTML exports and X bookmark CSVs.
  z.object({
    format: z.literal("items"),
    source: z.enum(["whatsapp", "x", "manual"]),
    items: z.array(z.object({
      url: z.string().trim().min(1).max(2048),
      rawText: z.string().max(4000).nullish().transform((value) => value?.trim() || null),
      title: z.string().max(200).nullish(),
      author: z.string().max(100).nullish(),
      postedAt: optionalDate,
    })).min(1).max(1000),
  }),
  // Sent directly by extensions/x-bookmark-exporter.
  z.object({
    format: z.literal("x"),
    posts: z.array(z.object({
      url: z.string().trim().min(1).max(2048),
      text: z.string().max(10_000).nullish(),
      author: z.string().max(100).nullish(),
      postedAt: z.string().max(64).nullish(),
    })).min(1).max(1000),
  }),
]);

export async function POST(request: Request) {
  return respond(request, async () => {
    const body = await readJson(request, input, { allowExtensions: true });
    if (body.format === "x") return importXPosts(body.posts);
    if (body.format === "items") return importItems(body.source, body.items);
    return importBookmarks(body.format, body.text);
  }, 200, extensionCors(request));
}

export async function OPTIONS(request: Request) {
  return new Response(null, { status: 204, headers: extensionCors(request) });
}
