import { NextResponse, type NextRequest } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { getStore } from "@/lib/store";
import {
  detectSignupDestination,
  normalizeDestinationInput,
} from "@/lib/url-check";
import { apiError, logApiError } from "@/lib/api-log";
import { checkRateLimit, rateLimitResponse } from "@/lib/rate-limit";
import { isValidDestination } from "@/lib/types";

/**
 * Live destination analysis for the create-link form: where the link
 * will land (signup page when found) and whether the site is already
 * connected (snippet present). Auth + rate-limited: this makes the
 * server fetch an arbitrary URL. Nothing is created here.
 */
export async function POST(request: NextRequest) {
  let userId: string | null = null;
  try {
    userId = (await auth()).userId;
  } catch (err) {
    logApiError("auth", err);
  }
  if (!userId) {
    return NextResponse.json({ error: "You need to be signed in." }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Request body must be valid JSON." }, { status: 400 });
  }
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return NextResponse.json({ error: "Request body must be an object." }, { status: 400 });
  }
  const { destination } = body as { destination?: unknown };
  const value =
    typeof destination === "string" ? normalizeDestinationInput(destination) : "";
  if (!isValidDestination(value)) {
    return NextResponse.json(
      { error: "Type your site domain, like yoursite.com." },
      { status: 400 }
    );
  }

  const limit = checkRateLimit(`dest-check:user:${userId}`, 30, 60_000);
  if (!limit.allowed) return rateLimitResponse(limit.retryAfterSeconds);

  try {
    const check = await detectSignupDestination(value);
    if (!check.ok) {
      return NextResponse.json({ error: check.error }, { status: 400 });
    }

    // Stronger evidence than static HTML: signups already tracked
    // from this site through the caller's own links prove the
    // snippet is live, even if it is injected after page load.
    let connection = check.connection;
    if (!connection.connected) {
      try {
        const host = new URL(value).hostname.replace(/^www\./, "").toLowerCase();
        const store = getStore();
        const links = await store.listLinks(userId);
        const codes = new Set(
          links
            .filter((l) => {
              try {
                return new URL(l.destination).hostname.replace(/^www\./, "").toLowerCase() === host;
              } catch {
                return false;
              }
            })
            .map((l) => l.code)
        );
        if (codes.size) {
          const signups = await store.listSignups(userId, { limit: 1000, offset: 0 });
          const mine = signups.filter((s) => s.link_code && codes.has(s.link_code));
          if (mine.length) {
            const latest = mine
              .map((s) => s.created_at)
              .sort()
              .at(-1);
            connection = {
              connected: true,
              evidence: `Signups already tracked from this site${latest ? ` (latest ${new Date(latest).toLocaleDateString("en-GB", { day: "numeric", month: "short" })})` : ""}`,
            };
          }
        }
      } catch {
        // Evidence only; static result stands.
      }
    }

    return NextResponse.json({
      destination: check.destination,
      detectedSignupPage: check.detected,
      pageTitle: check.title ?? null,
      warning: check.warning ?? null,
      connection,
    });
  } catch (err) {
    return apiError("POST /api/destination-check", err, "Could not analyse that site.");
  }
}
