import "server-only";
import { z } from "zod";
import { withDbRequest } from "@/server/db";

export class ApiError extends Error {
  constructor(public readonly status: number, message: string) {
    super(message);
  }
}

// Browser extensions have their own origin. Web pages cannot claim one of these.
const extensionOrigin = /^(?:chrome|moz|safari-web)-extension:\/\/[a-z0-9-]+$/i;

/** CORS headers for routes that accept calls from the local browser extension. */
export function extensionCors(request: Request): Record<string, string> {
  const origin = request.headers.get("origin");
  if (!origin || !extensionOrigin.test(origin)) return {};
  return {
    "Access-Control-Allow-Origin": origin,
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
    "Access-Control-Max-Age": "600",
    Vary: "Origin",
  };
}

export async function respond(request: Request, action: () => Promise<unknown>, status = 200, headers: Record<string, string> = {}) {
  return handle(request, () => withDbRequest(action), status, headers);
}

/**
 * For routes that wait on Claude. The action must wrap its own database work in
 * withDbRequest so a slow model call does not hold up other requests.
 */
export async function respondUnlocked(request: Request, action: () => Promise<unknown>, status = 200) {
  return handle(request, action, status, {});
}

async function handle(request: Request, action: () => Promise<unknown>, status: number, headers: Record<string, string>) {
  try {
    const host = request.headers.get("host") ?? new URL(request.url).host;
    // A non-loopback host is allowed only when src/proxy.ts is enforcing ACCESS_PASSWORD.
    if (!process.env.ACCESS_PASSWORD && !/^(?:127\.0\.0\.1|localhost|\[::1\])(?::\d+)?$/i.test(host)) {
      throw new ApiError(403, "Use a loopback address to access the local API.");
    }
    return Response.json(await action(), { status, headers: { ...headers, "Cache-Control": "no-store" } });
  } catch (error) {
    if (error instanceof ApiError) {
      return Response.json({ error: error.message }, { status: error.status, headers });
    }
    if (error instanceof z.ZodError) {
      return Response.json({
        error: "Invalid input.",
        issues: error.issues.map(({ path, message }) => ({ path, message })),
      }, { status: 400, headers });
    }
    console.error("Bookmark API request failed:", error instanceof Error ? error.name : "UnknownError");
    return Response.json({ error: "Request failed. Check that the local database has been migrated." }, { status: 500, headers });
  }
}

export async function readJson<T>(request: Request, schema: z.ZodType<T>, options: { allowExtensions?: boolean } = {}): Promise<T> {
  if (request.headers.get("content-type")?.split(";")[0].trim().toLowerCase() !== "application/json") {
    throw new ApiError(415, "Send an application/json request body.");
  }

  const origin = request.headers.get("origin");
  const requestUrl = new URL(request.url);
  const host = request.headers.get("host") ?? requestUrl.host;
  // Behind a tunnel the browser origin is the public HTTPS hostname.
  const forwardedHost = request.headers.get("x-forwarded-host");
  const forwardedProto = request.headers.get("x-forwarded-proto") ?? "https";
  const sameOrigin = origin === new URL(requestUrl.protocol + "//" + host).origin
    || (!!process.env.ACCESS_PASSWORD && !!forwardedHost && origin === `${forwardedProto}://${forwardedHost}`);
  if (origin && !sameOrigin && !(options.allowExtensions && extensionOrigin.test(origin))) {
    throw new ApiError(403, "Requests from another origin are disabled.");
  }

  const maxBytes = 1024 * 1024;
  if (Number(request.headers.get("content-length")) > maxBytes) {
    throw new ApiError(413, "Request body exceeds 1 MiB.");
  }
  const reader = request.body?.getReader();
  const decoder = new TextDecoder();
  let bytes = 0;
  let body = "";
  if (reader) {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > maxBytes) {
        await reader.cancel();
        throw new ApiError(413, "Request body exceeds 1 MiB.");
      }
      body += decoder.decode(value, { stream: true });
    }
    body += decoder.decode();
  }

  let value: unknown;
  try {
    value = JSON.parse(body);
  } catch {
    throw new ApiError(400, "Send a valid JSON body.");
  }
  return schema.parse(value);
}
