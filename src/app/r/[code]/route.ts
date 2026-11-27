import { NextResponse, type NextRequest } from "next/server";
import { getStore } from "@/lib/store";

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ code: string }> }
) {
  const { code } = await params;
  const store = getStore();
  const link = await store.getLinkByCode(code);

  if (!link) {
    const home = new URL("/?unknown=1", request.url);
    return NextResponse.redirect(home, 307);
  }

  await store.recordClick(code);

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
  // 30 days, SameSite Lax, path root. This is the backup for same-domain
  // flows; the ?ss_ref param above is what other sites actually read.
  response.cookies.set("ss_ref", code, {
    path: "/",
    maxAge: 30 * 24 * 60 * 60,
    sameSite: "lax",
  });
  return response;
}
