import { NextResponse, type NextRequest } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { getStore } from "@/lib/store";
import { isValidDestination } from "@/lib/types";
import { apiError, logApiError } from "@/lib/api-log";

/**
 * Link groups: one group = one product / startup, named by the user.
 * Every handler here requires a Clerk session. No session → 401, no
 * data. Groups are scoped to the caller exactly like links — another
 * owner's group id answers 404, never revealing that it exists.
 * Groups themselves are unlimited; the 15-link free limit counts links
 * only, across all groups.
 */
async function requireUserId(): Promise<string | null> {
  try {
    const { userId } = await auth();
    return userId;
  } catch (err) {
    // Auth backend misconfigured/unreachable: fail closed (401), log
    // the real cause, never leak it to the client.
    logApiError("auth", err);
    return null;
  }
}

function unauthorized() {
  return NextResponse.json(
    { error: "You need to be signed in." },
    { status: 401 }
  );
}

export async function GET() {
  const userId = await requireUserId();
  if (!userId) return unauthorized();
  try {
    const store = getStore();
    const groups = await store.listGroups(userId);
    return NextResponse.json({ groups });
  } catch (err) {
    return apiError("GET /api/groups", err, "Could not load groups.");
  }
}

export async function POST(request: NextRequest) {
  const userId = await requireUserId();
  if (!userId) return unauthorized();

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

  // Whitelist: only name + site are read. Extra fields (role, plan,
  // admin, userId, __proto__, …) are ignored, never merged.
  const { name, site } = body as { name?: unknown; site?: unknown };

  if (typeof name !== "string" || name.trim().length === 0) {
    return NextResponse.json(
      { error: "name must be a non-empty string." },
      { status: 400 }
    );
  }
  if (name.trim().length > 80) {
    return NextResponse.json(
      { error: "name must be 80 characters or fewer." },
      { status: 400 }
    );
  }
  if (site !== undefined && typeof site !== "string") {
    return NextResponse.json(
      { error: "site must be a string." },
      { status: 400 }
    );
  }
  if (
    typeof site === "string" &&
    site.trim().length > 0 &&
    !isValidDestination(site)
  ) {
    return NextResponse.json(
      { error: "site must be a real http or https URL." },
      { status: 400 }
    );
  }

  try {
    const store = getStore();
    const group = await store.createGroup(
      {
        name: name.trim(),
        site: typeof site === "string" ? site.trim() : undefined,
      },
      userId
    );
    return NextResponse.json({ group }, { status: 201 });
  } catch (err) {
    return apiError("POST /api/groups", err, "Could not create group.");
  }
}

export async function DELETE(request: NextRequest) {
  const userId = await requireUserId();
  if (!userId) return unauthorized();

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

  // Whitelist: only `id` is read; anything else is ignored.
  const { id } = body as { id?: unknown };
  if (typeof id !== "string" || id.trim().length === 0) {
    return NextResponse.json(
      { error: "id must be a non-empty string." },
      { status: 400 }
    );
  }

  try {
    const store = getStore();
    // Deleting a group never deletes its links: they become Ungrouped.
    const deleted = await store.deleteGroup(id.trim(), userId);
    if (!deleted) {
      return NextResponse.json(
        { error: "No group exists with that id." },
        { status: 404 }
      );
    }
    return NextResponse.json({ deleted: true, id: id.trim() });
  } catch (err) {
    return apiError("DELETE /api/groups", err, "Could not delete group.");
  }
}
