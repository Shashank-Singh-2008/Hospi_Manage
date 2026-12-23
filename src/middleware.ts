import { NextRequest, NextResponse } from "next/server";

const STATE_CHANGING_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);

export function middleware(req: NextRequest) {
  if (
    req.nextUrl.pathname.startsWith("/api/") &&
    STATE_CHANGING_METHODS.has(req.method)
  ) {
    const origin = req.headers.get("origin");
    if (origin) {
      const forwardedHost = req.headers.get("x-forwarded-host");
      const host = forwardedHost?.split(",")[0]?.trim() || req.headers.get("host");
      try {
        const originHost = new URL(origin).host;
        if (host && originHost !== host) {
          return NextResponse.json(
            { error: "Cross-origin request blocked" },
            { status: 403 }
          );
        }
      } catch {
        return NextResponse.json({ error: "Invalid Origin header" }, { status: 403 });
      }
    }
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/api/:path*"],
};
