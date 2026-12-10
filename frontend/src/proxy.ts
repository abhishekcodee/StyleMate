import { NextResponse, type NextRequest } from "next/server";

/** Sends signed-out visitors to log in early. The API checks every request for real. */
export function proxy(request: NextRequest) {
  if (request.cookies.has("stylemate_session")) return NextResponse.next();
  const url = new URL("/login", request.url);
  url.searchParams.set("next", request.nextUrl.pathname);
  return NextResponse.redirect(url);
}

export const config = { matcher: ["/app/:path*", "/admin/:path*", "/onboarding"] };
