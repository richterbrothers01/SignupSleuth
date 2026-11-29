import { NextResponse, type NextRequest } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { getStore, isDemoMode } from "@/lib/store";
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

/**
 * Reading signups requires a Clerk session. No session → 401, no data.
 * The list is scoped to the caller's own links (see store.listSignups).
 * POST stays public: the snippet on other people's sites calls it with
 * no session, and it only records a signup against an existing code.
 */
export async function GET() {
  const { userId } = await auth();
  if (!userId) {
    return NextResponse.json(
      { error: "You need to be signed in." },
      { status: 401 }
    );
  }
  try {
    const store = getStore();
    const signups = await store.listSignups(userId);
    return NextResponse.json({ signups, demo: isDemoMode() });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error ? err.message : "Could not load signups.",
      },
      { status: 500 }
    );
  }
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

  const { code, source, attemptId } = body as {
    code?: unknown;
    source?: unknown;
    attemptId?: unknown;
  };

  const sourceValue: SignupSource = source === "field" ? "field" : "link";
  // The snippet's per-attempt id: optional, unguessable, only ever used
  // to retract this one row again. A bad value is ignored, never stored.
  const attemptValue =
    typeof attemptId === "string" && attemptId.trim().length > 0 && attemptId.length <= 128
      ? attemptId.trim()
      : null;

  try {
    let linkCode: string | null = null;
    if (typeof code === "string" && code.trim().length > 0) {
      const store = getStore();
      const link = await store.getLinkByCode(code.trim());
      if (!link) {
        return cors(
          NextResponse.json(
            { error: "No link exists with that code." },
            { status: 400 }
          )
        );
      }
      linkCode = link.code;
    }

    const store = getStore();
    const signup = await store.recordSignup(linkCode, sourceValue, attemptValue);
    return cors(NextResponse.json({ signup }, { status: 201 }));
  } catch (err) {
    return cors(
      NextResponse.json(
        {
          error:
            err instanceof Error ? err.message : "Could not record signup.",
        },
        { status: 500 }
      )
    );
  }
}
