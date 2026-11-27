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

  const response = NextResponse.redirect(link.destination, 307);
  // Attribution cookie on the redirect response itself, so Safari keeps it.
  // 30 days, SameSite Lax, path root.
  response.cookies.set("ss_ref", code, {
    path: "/",
    maxAge: 30 * 24 * 60 * 60,
    sameSite: "lax",
  });
  return response;
}
