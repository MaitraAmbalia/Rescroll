import { NextResponse, type NextRequest } from "next/server";

const loopback = /^(?:127\.0\.0\.1|localhost|\[::1\])(?::\d+)?$/i;

/**
 * Optional password gate for sharing the app through a tunnel. When ACCESS_PASSWORD is set,
 * requests that arrive through a proxy or on a non-loopback host must send HTTP Basic credentials
 * (any username, that password). Direct local use stays open.
 */
export function proxy(request: NextRequest) {
  const password = process.env.ACCESS_PASSWORD;
  if (!password) return NextResponse.next();

  const host = request.headers.get("host") ?? "";
  // Next.js sets x-forwarded-* itself, so only Cloudflare's header marks a tunneled request.
  const tunneled = request.headers.has("cf-connecting-ip");
  if (loopback.test(host) && !tunneled) return NextResponse.next();

  const header = request.headers.get("authorization") ?? "";
  if (header.startsWith("Basic ")) {
    try {
      const decoded = atob(header.slice(6));
      if (decoded.slice(decoded.indexOf(":") + 1) === password) return NextResponse.next();
    } catch {
      // Fall through to the challenge.
    }
  }
  return new NextResponse("Password required.", {
    status: 401,
    headers: { "WWW-Authenticate": 'Basic realm="Bookmark", charset="UTF-8"', "Cache-Control": "no-store" },
  });
}

export const config = {
  matcher: "/((?!_next/static|_next/image|favicon.ico).*)",
};
