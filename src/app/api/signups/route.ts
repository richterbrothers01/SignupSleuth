import { NextResponse, type NextRequest } from "next/server";
import { getStore, isDemoMode } from "@/lib/store";
import type { SignupSource } from "@/lib/types";

export async function GET() {
  try {
    const store = getStore();
    const signups = await store.listSignups();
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
    return NextResponse.json(
      { error: "Request body must be valid JSON." },
      { status: 400 }
    );
  }

  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return NextResponse.json(
      { error: "Request body must be an object." },
      { status: 400 }
    );
  }

  const { code, source } = body as { code?: unknown; source?: unknown };

  const sourceValue: SignupSource = source === "field" ? "field" : "link";

  try {
    let linkCode: string | null = null;
    if (typeof code === "string" && code.trim().length > 0) {
      const store = getStore();
      const link = await store.getLinkByCode(code.trim());
      if (!link) {
        return NextResponse.json(
          { error: "No link exists with that code." },
          { status: 400 }
        );
      }
      linkCode = link.code;
    }

    const store = getStore();
    const signup = await store.recordSignup(linkCode, sourceValue);
    return NextResponse.json({ signup }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error ? err.message : "Could not record signup.",
      },
      { status: 500 }
    );
  }
}
