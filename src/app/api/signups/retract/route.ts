import { NextResponse, type NextRequest } from "next/server";
import { ATTEMPT_ID_RE, getStore } from "@/lib/store";
import { apiError } from "@/lib/api-log";
import {
  checkRateLimit,
  clientIp,
  rateLimitResponse,
} from "@/lib/rate-limit";

// Retract one signup the snippet recorded optimistically.
//
// The one-line snippet reports a classic-form signup with sendBeacon the
// moment the browser leaves the signup page — before it knows whether the
// signup actually worked. If the page reloads showing an error, the
// snippet calls this endpoint with the same code + attemptId to take that
// one signup back.
//
// No auth: the attemptId is a random UUID the snippet itself generated, so
// knowing it is the only way in — and it can only ever delete the single
// row carrying that exact attempt id, never anything by code alone.
// Idempotent: 200 with retracted:false when nothing matches.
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

export async function POST(request: NextRequest) {
  // Per-IP cap: retract is unauthenticated, so guessing attempts get
  // throttled even though a UUID attemptId is unguessable in practice.
  const ip = clientIp(request);
  const perIp = checkRateLimit(`retract:ip:${ip}`, 20, 60_000);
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

  // Whitelist: only code + attemptId are read; anything else (role,
  // plan, admin, __proto__, …) is ignored, never merged into an object.
  const { code, attemptId } = body as { code?: unknown; attemptId?: unknown };

  if (
    typeof code !== "string" ||
    code.trim().length === 0 ||
    code.trim().length > 128 ||
    typeof attemptId !== "string" ||
    // Exact UUID shape (36 chars) enforced server-side: the snippet
    // only ever sends crypto.randomUUID() values, so anything else is
    // not a real retract and never reaches the store.
    !ATTEMPT_ID_RE.test(attemptId.trim())
  ) {
    return cors(
      NextResponse.json(
        { error: "Both code and attemptId are required." },
        { status: 400 }
      )
    );
  }

  try {
    const store = getStore();
    const retracted = await store.retractSignup(code.trim(), attemptId.trim());
    return cors(NextResponse.json({ retracted }, { status: 200 }));
  } catch (err) {
    return cors(
      apiError("POST /api/signups/retract", err, "Could not retract signup.")
    );
  }
}
