import { NextResponse, type NextRequest } from "next/server";
import { getStore } from "@/lib/store";
import { logApiError } from "@/lib/api-log";
import { clientIp, throttleOnce } from "@/lib/rate-limit";

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ code: string }> }
) {
  const { code } = await params;

  let link;
  try {
    const store = getStore();
    link = await store.getLinkByCode(code);
  } catch (err) {
    // Store misconfigured/unreachable (e.g. DATABASE_URL missing in
    // production — getStore fails closed). Generic 500, real cause
    // logged; never pretend the link does not exist.
    logApiError("GET /r/[code]", err);
    return new NextResponse("Something went wrong.", { status: 500 });
  }

  if (!link) {
    const home = new URL("/?unknown=1", request.url);
    return NextResponse.redirect(home, 307);
  }

  // Click throttle: the same IP + code inside 10 seconds records one
  // click, not many (refresh spam, double-taps, prefetchers). The
  // redirect itself is never delayed or changed.
  if (throttleOnce(`click:${clientIp(request)}:${code}`, 10_000)) {
    try {
      await getStore().recordClick(code);
    } catch (err) {
      // A failed click record must never break the redirect.
      logApiError("GET /r/[code] recordClick", err);
    }
  }

  // The destination site is a different origin, so it cannot read the
  // ss_ref cookie set below. The code travels in the URL instead:
  // ?ss_ref={code} is appended to the destination (existing query params
  // are kept). Only the short code goes in the param, never personal
  // data. The snippet on the destination reads it from the URL.
  let destination = link.destination;
  try {
    const dest = new URL(link.destination);
    dest.searchParams.set("ss_ref", code);
    destination = dest.toString();
  } catch {
    // The destination was validated when the link was created, so this
    // should not happen; fall back to the plain destination.
  }

  const response = NextResponse.redirect(destination, 307);
  // Attribution cookie on the redirect response itself, so Safari keeps it.
  // 30 days, SameSite Lax, path root. Secure in production (HTTPS only);
  // left off in development so http://localhost still works. This is the
  // backup for same-domain flows; the ?ss_ref param above is what other
  // sites actually read.
  response.cookies.set("ss_ref", code, {
    path: "/",
    maxAge: 30 * 24 * 60 * 60,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
  });
  return response;
}
