import { NextResponse, type NextRequest } from "next/server";
import { ATTEMPT_ID_RE, getStore } from "@/lib/store";
import { apiError } from "@/lib/api-log";
import {
  checkRateLimit,
  clientIp,
  rateLimitResponse,
} from "@/lib/rate-limit";

/**
 * Activation events (29 Dec 2026): the snippet POSTs here cross-origin
 * when a signed-up user does the thing that matters
 * (SignupSleuth.reportActivation("created_project")). Public like
 * /api/signups, same CORS + rate-limit shape; only records an event
 * against an existing public short code. Event names are short
 * snake_case identifiers, never free text.
 */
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

export async function OPTIONS() {
  return cors(new NextResponse(null, { status: 204 }));
}

const EVENT_NAME_RE = /^[a-z][a-z0-9_]{0,39}$/;

export async function POST(request: NextRequest) {
  const ip = clientIp(request);
  const perIp = checkRateLimit(`events:ip:${ip}`, 30, 60_000);
  if (!perIp.allowed) return cors(rateLimitResponse(perIp.retryAfterSeconds));

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return cors(
      NextResponse.json({ error: "Request body must be valid JSON." }, { status: 400 })
    );
  }
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return cors(
      NextResponse.json({ error: "Request body must be an object." }, { status: 400 })
    );
  }
  const { code, event, attemptId } = body as {
    code?: unknown;
    event?: unknown;
    attemptId?: unknown;
  };
  const eventValue =
    typeof event === "string" && EVENT_NAME_RE.test(event.trim())
      ? event.trim()
      : "activated";
  const attemptValue =
    typeof attemptId === "string" && ATTEMPT_ID_RE.test(attemptId.trim())
      ? attemptId.trim()
      : null;

  try {
    if (typeof code !== "string" || code.trim().length === 0) {
      return cors(
        NextResponse.json({ error: "code is required." }, { status: 400 })
      );
    }
    const store = getStore();
    const link = await store.getLinkByCode(code.trim());
    if (!link) {
      return cors(
        NextResponse.json({ error: "No link exists with that code." }, { status: 400 })
      );
    }
    const perCode = checkRateLimit(`events:code:${link.code}`, 120, 60_000);
    if (!perCode.allowed) {
      return cors(rateLimitResponse(perCode.retryAfterSeconds));
    }
    const activation = await store.recordActivation(
      link.code,
      eventValue,
      attemptValue
    );
    return cors(NextResponse.json({ activation }, { status: 201 }));
  } catch (err) {
    return cors(apiError("POST /api/events", err, "Could not record activation."));
  }
}
