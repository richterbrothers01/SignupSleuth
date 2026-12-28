import { NextResponse, type NextRequest } from "next/server";
import { getStore } from "@/lib/store";
import { pickBioLink } from "@/lib/insights";
import { logApiError } from "@/lib/api-log";
import { clientIp, throttleOnce } from "@/lib/rate-limit";

/**
 * Stable bio link (29 Dec 2026): one URL for the bio that always
 * points at the newest post's link ("latest") or cycles daily
 * through posts ("rotate"), so the bio never needs editing per post
 * and every signup still traces to the exact post behind it.
 */
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ slug: string }> }
) {
  const { slug } = await params;
  try {
    const store = getStore();
    const found = await store.getBioLinkBySlug(slug.toLowerCase());
    if (!found) {
      return NextResponse.redirect(new URL("/?unknown=1", request.url), 307);
    }
    const links = await store.listLinks(found.userId);
    const scoped = found.bio.group_id
      ? links.filter((l) => l.group_id === found.bio.group_id)
      : links;
    const link = pickBioLink(scoped, found.bio.mode);
    if (!link) {
      return NextResponse.redirect(new URL("/?unknown=1", request.url), 307);
    }
    if (throttleOnce(`click:${clientIp(request)}:${link.code}`, 10_000)) {
      try {
        await store.recordClick(link.code);
      } catch (err) {
        logApiError("GET /bio/[slug] recordClick", err);
      }
    }
    let destination = link.destination;
    try {
      const dest = new URL(link.destination);
      dest.searchParams.set("ss_ref", link.code);
      destination = dest.toString();
    } catch {
      // Destination was validated at creation; plain fallback.
    }
    const response = NextResponse.redirect(destination, 307);
    response.cookies.set("ss_ref", link.code, {
      path: "/",
      maxAge: 30 * 24 * 60 * 60,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
    });
    return response;
  } catch (err) {
    logApiError("GET /bio/[slug]", err);
    return new NextResponse("Something went wrong.", { status: 500 });
  }
}
