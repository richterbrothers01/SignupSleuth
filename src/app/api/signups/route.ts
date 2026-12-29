import { NextResponse, type NextRequest } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { ATTEMPT_ID_RE, getStore, isDemoMode } from "@/lib/store";
import { apiError } from "@/lib/api-log";
import {
  checkRateLimit,
  clientIp,
  rateLimitResponse,
} from "@/lib/rate-limit";
import type { SignupSource } from "@/lib/types";

// The public snippet (public/snippet.js) POSTs here from ANY site's signup
// page, so this route must answer cross-origin requests. Without these
// headers the browser would block the snippet's fetch and no signup could
// ever be reported from another origin. No credentials are sent, so a
// wildcard origin is safe here: the endpoint only records an anonymous
// signup against a public short code.
const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
};

function cors(res: Response): Response {
  for (const [key, value] of Object.entries(CORS_HEADERS)) {
    res.headers.set(key, value);
  }
  return res;
}

/** Preflight for the snippet's cross-origin POST. */
export async function OPTIONS() {
  return cors(new NextResponse(null, { status: 204 }));
}

const MINUTE = 60_000;

/**
 * Reading signups requires a Clerk session. No session → 401, no data.
 * The list is scoped to the caller's own links (see store.listSignups).
 * POST stays public: the snippet on other people's sites calls it with
 * no session, and it only records a signup against an existing code.
 *
 * Pagination: ?limit= (default 200, max 1000) and ?offset= (default 0),
 * newest first. The response shape is unchanged ({ signups, demo }) so
 * existing dashboard/analytics/groups consumers keep working; the full
 * total rides in the X-Total-Count header. NOTE: consumers that fetch
 * without params now see only the newest 200 — pass ?limit=1000 for a
 * wider window.
 */
export async function GET(request: NextRequest) {
  try {
    const { userId } = await auth();
    if (!userId) {
      return NextResponse.json(
        { error: "You need to be signed in." },
        { status: 401 }
      );
    }
    const params = request.nextUrl.searchParams;
    const rawLimit = Number.parseInt(params.get("limit") ?? "", 10);
    const rawOffset = Number.parseInt(params.get("offset") ?? "", 10);
    const limit = Number.isNaN(rawLimit)
      ? 200
      : Math.min(1000, Math.max(1, rawLimit));
    const offset = Number.isNaN(rawOffset) ? 0 : Math.max(0, rawOffset);

    const store = getStore();
    const [signups, total] = await Promise.all([
      store.listSignups(userId, { limit, offset }),
      store.countSignups(userId),
    ]);
    const res = NextResponse.json({ signups, demo: isDemoMode() });
    res.headers.set("X-Total-Count", String(total));
    res.headers.set("X-Limit", String(limit));
    res.headers.set("X-Offset", String(offset));
    return res;
  } catch (err) {
    return apiError("GET /api/signups", err, "Could not load signups.");
  }
}

export async function POST(request: NextRequest) {
  const ip = clientIp(request);
  // Per-IP cap first, before parsing: shed floods cheaply. (In-memory,
  // per-isolate — see rate-limit.ts for the honest limits.)
  const perIp = checkRateLimit(`signups:ip:${ip}`, 30, MINUTE);
  if (!perIp.allowed) return cors(rateLimitResponse(perIp.retryAfterSeconds));

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return cors(
      NextResponse.json(
        { error: "Request body must be valid JSON." },
        { status: 400 }
      )
    );
  }

  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return cors(
      NextResponse.json(
        { error: "Request body must be an object." },
        { status: 400 }
      )
    );
  }

  // Whitelist: only these three fields are ever read. Anything else in
  // the body (role, plan, admin, __proto__, …) is ignored — never merged
  // into an object, so no mass-assignment or prototype pollution.
  const { code, source, attemptId, lagMs, selfReport, siteHost } = body as {
    code?: unknown;
    source?: unknown;
    attemptId?: unknown;
    lagMs?: unknown;
    selfReport?: unknown;
    siteHost?: unknown;
  };
  // Insights extras, each bounded/whitelisted: lag 0..90 days,
  // self-report short plain text, site host a bare hostname only.
  const lagValue =
    typeof lagMs === "number" && Number.isFinite(lagMs) && lagMs >= 0 && lagMs <= 90 * 86_400_000
      ? Math.round(lagMs)
      : null;
  const selfReportValue =
    typeof selfReport === "string" && selfReport.trim().length > 0 && selfReport.trim().length <= 60
      ? selfReport.trim()
      : null;
  const siteHostValue =
    typeof siteHost === "string" &&
    /^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$/i.test(siteHost.trim())
      ? siteHost.trim().toLowerCase()
      : null;

  // Only link-tracked signups exist (30 Dec 2026): any other source
  // value is ignored and a missing code is rejected below.
  void source;
  const sourceValue: SignupSource = "link";
  // The snippet's per-attempt id: optional, unguessable, only ever used
  // to dedupe/retract this one row. Must be UUID-shaped; a bad value is
  // ignored (recorded as null), never stored.
  const attemptValue =
    typeof attemptId === "string" && ATTEMPT_ID_RE.test(attemptId.trim())
      ? attemptId.trim()
      : null;

  try {
    if (typeof code !== "string" || code.trim().length === 0) {
      return cors(
        NextResponse.json(
          { error: "A short link code is required. Signups without a link are not tracked." },
          { status: 400 }
        )
      );
    }
    const link = await getStore().getLinkByCode(code.trim());
    if (!link) {
      return cors(
        NextResponse.json(
          { error: "No link exists with that code." },
          { status: 400 }
        )
      );
    }
    const linkCode = link.code;
    const perCode = checkRateLimit(`signups:code:${linkCode}`, 120, MINUTE);
    if (!perCode.allowed) {
      return cors(rateLimitResponse(perCode.retryAfterSeconds));
    }

    const store = getStore();
    const ua = request.headers.get("user-agent") ?? "";
    const digest = await crypto.subtle.digest(
      "SHA-256",
      new TextEncoder().encode(`${ip}|${ua}|${linkCode}`)
    );
    const dedupeKey = [...new Uint8Array(digest)]
      .map((b) => b.toString(16).padStart(2, "0")).join("");
    const signup = await store.recordSignup(linkCode, sourceValue, attemptValue, {
      lagMs: lagValue,
      selfReport: selfReportValue,
      siteHost: siteHostValue,
      dedupeKey,
    });
    return cors(NextResponse.json({ signup }, { status: 201 }));
  } catch (err) {
    return cors(
      apiError("POST /api/signups", err, "Could not record signup.")
    );
  }
}
