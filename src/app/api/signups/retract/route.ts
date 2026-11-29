import { NextResponse, type NextRequest } from "next/server";
import { getStore } from "@/lib/store";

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

function cors(res: NextResponse): NextResponse {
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

  const { code, attemptId } = body as { code?: unknown; attemptId?: unknown };

  if (
    typeof code !== "string" ||
    code.trim().length === 0 ||
    typeof attemptId !== "string" ||
    attemptId.trim().length === 0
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
      NextResponse.json(
        {
          error:
            err instanceof Error ? err.message : "Could not retract signup.",
        },
        { status: 500 }
      )
    );
  }
}
