import { NextResponse, type NextRequest } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { getStore, isDemoMode, LinkLimitError } from "@/lib/store";
import {
  detectSignupDestination,
  normalizeDestinationInput,
} from "@/lib/url-check";
import { SHORT_LINK_HOST } from "@/lib/short-link";
import { apiError, logApiError } from "@/lib/api-log";
import { checkRateLimit, rateLimitResponse } from "@/lib/rate-limit";
import {
  FREE_LINK_LIMIT,
  isValidChannel,
  isValidDestination,
  validTag,
  type Channel,
} from "@/lib/types";

/**
 * Every handler here requires a Clerk session. No session → 401, no
 * data. The caller's userId scopes every store call, so one account can
 * only ever see, create or delete its own links. (28 Nov 2026: these
 * routes had no auth check at all, and listLinks returned every
 * account's links to any caller.)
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

export async function GET() {
  const userId = await requireUserId();
  if (!userId) {
    return NextResponse.json(
      { error: "You need to be signed in." },
      { status: 401 }
    );
  }
  try {
    const store = getStore();
    const links = await store.listLinks(userId);
    return NextResponse.json({ links, demo: isDemoMode() });
  } catch (err) {
    // Return JSON, never an empty 500: the dashboard shows this message
    // instead of pretending the list is empty. Generic message only —
    // the raw error is logged server-side, never sent to the client.
    return apiError("GET /api/links", err, "Could not load links.");
  }
}

export async function DELETE(request: NextRequest) {
  const userId = await requireUserId();
  if (!userId) {
    return NextResponse.json(
      { error: "You need to be signed in." },
      { status: 401 }
    );
  }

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

  // Whitelist: only `code` is read. Extra fields (role, plan, admin,
  // __proto__, …) are ignored, never merged into an object.
  const { code } = body as { code?: unknown };
  if (typeof code !== "string" || code.trim().length === 0) {
    return NextResponse.json(
      { error: "code must be a non-empty string." },
      { status: 400 }
    );
  }

  try {
    const store = getStore();
    const deleted = await store.deleteLink(code.trim(), userId);
    if (!deleted) {
      return NextResponse.json(
        { error: "No link exists with that code." },
        { status: 404 }
      );
    }
    return NextResponse.json({ deleted: true, code: code.trim() });
  } catch (err) {
    return apiError("DELETE /api/links", err, "Could not delete link.");
  }
}

export async function POST(request: NextRequest) {
  const userId = await requireUserId();
  if (!userId) {
    return NextResponse.json(
      { error: "You need to be signed in." },
      { status: 401 }
    );
  }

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

  // Whitelist: only these four fields are read. Extra fields (role,
  // plan, admin, userId, __proto__, …) are ignored, never merged.
  const { destination, name, channel, groupId, angle, format } = body as {
    destination?: unknown;
    name?: unknown;
    channel?: unknown;
    groupId?: unknown;
    angle?: unknown;
    format?: unknown;
  };
  const angleValue = validTag(angle);
  const formatValue = validTag(format);
  if (angleValue === null || formatValue === null) {
    return NextResponse.json(
      { error: "Angle and format tags must be short plain text (40 characters max)." },
      { status: 400 }
    );
  }

  // Resolve the group first, when one is named: it must belong to the
  // caller, and its site becomes the default destination when no
  // destination is given.
  let groupSite = "";
  let groupIdValue: string | null = null;
  if (groupId !== undefined) {
    if (typeof groupId !== "string" || groupId.trim().length === 0) {
      return NextResponse.json(
        { error: "groupId must be a non-empty string." },
        { status: 400 }
      );
    }
    try {
      const store = getStore();
      const groups = await store.listGroups(userId);
      const group = groups.find((g) => g.id === groupId.trim());
      if (!group) {
        return NextResponse.json(
          { error: "No group exists with that id." },
          { status: 404 }
        );
      }
      groupIdValue = group.id;
      groupSite = group.site;
    } catch (err) {
      return apiError("POST /api/links (load groups)", err, "Could not load groups.");
    }
  }

  // No destination given inside a group? Fall back to the group's site.
  // Domain-only input is fine: https:// is added automatically.
  let destinationValue =
    typeof destination === "string"
      ? normalizeDestinationInput(destination)
      : "";
  if (!isValidDestination(destinationValue)) {
    if (groupIdValue && isValidDestination(normalizeDestinationInput(groupSite))) {
      destinationValue = normalizeDestinationInput(groupSite);
    } else {
      return NextResponse.json(
        { error: "Type your site domain, like yoursite.com." },
        { status: 400 }
      );
    }
  }

  if (name !== undefined && typeof name !== "string") {
    return NextResponse.json(
      { error: "name must be a string." },
      { status: 400 }
    );
  }

  if (name !== undefined && name.trim().length > 80) {
    return NextResponse.json(
      { error: "name must be 80 characters or fewer." },
      { status: 400 }
    );
  }

  let channelValue: Channel = "Other";
  if (channel !== undefined) {
    if (!isValidChannel(channel)) {
      return NextResponse.json(
        {
          error:
            "channel must be one of Instagram, X, Reddit, YouTube, Other.",
        },
        { status: 400 }
      );
    }
    channelValue = channel;
  }

  try {
    const store = getStore();
    // The free limit counts the CALLER's links only, not everyone's.
    const existing = await store.listLinks(userId);
    if (existing.length >= FREE_LINK_LIMIT) {
      return NextResponse.json(
        {
          error: `Free plan allows ${FREE_LINK_LIMIT} links. Upgrade to Pro for unlimited links.`,
        },
        { status: 403 }
      );
    }

    // Destination checks make this server fetch an arbitrary URL, so
    // they are rate-limited per user (SSRF/abuse dampening; in-memory
    // per-isolate, see rate-limit.ts).
    const destCheck = checkRateLimit(`dest-check:user:${userId}`, 20, 60_000);
    if (!destCheck.allowed) {
      return rateLimitResponse(destCheck.retryAfterSeconds);
    }

    // Verify the destination is a real, reachable web page before the
    // link is created. A dead or non-page URL is refused with a plain
    // reason, and no link is stored.
    // Analyse the site and land the link on its signup page when one
    // is found (signup button href, else common paths). Homepage +
    // warning when none is found. Every fetch is SSRF-checked.
    const check = await detectSignupDestination(destinationValue);
    if (!check.ok) {
      return NextResponse.json({ error: check.error }, { status: 400 });
    }
    destinationValue = check.destination;

    const link = await store.createLink(
      {
        destination: destinationValue,
        name: typeof name === "string" ? name.trim() : undefined,
        channel: channelValue,
        groupId: groupIdValue,
        angle: angleValue,
        format: formatValue,
      },
      userId,
      FREE_LINK_LIMIT
    );

    const url = `${SHORT_LINK_HOST}/r/${link.code}`;
    return NextResponse.json(
      {
        code: link.code,
        url,
        link,
        pageTitle: check.title ?? null,
        destination: check.destination,
        detectedSignupPage: check.detected,
        warning: check.warning ?? null,
        connection: check.connection,
      },
      { status: 201 }
    );
  } catch (err) {
    if (err instanceof LinkLimitError) {
      return NextResponse.json(
        {
          error: `Free plan allows ${FREE_LINK_LIMIT} links. Upgrade to Pro for unlimited links.`,
        },
        { status: 403 }
      );
    }
    return apiError("POST /api/links", err, "Could not create link.");
  }
}

/**
 * Move a link into a group, or back to Ungrouped (groupId: null).
 * Ownership is checked on both the link and the target group; a miss
 * on either side answers 404, never revealing what exists.
 */
export async function PATCH(request: NextRequest) {
  const userId = await requireUserId();
  if (!userId) {
    return NextResponse.json(
      { error: "You need to be signed in." },
      { status: 401 }
    );
  }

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

  // Whitelist: only code + groupId are read; anything else is ignored.
  const { code, groupId } = body as { code?: unknown; groupId?: unknown };
  if (typeof code !== "string" || code.trim().length === 0) {
    return NextResponse.json(
      { error: "code must be a non-empty string." },
      { status: 400 }
    );
  }
  if (groupId !== null && typeof groupId !== "string") {
    return NextResponse.json(
      { error: "groupId must be a string or null." },
      { status: 400 }
    );
  }

  try {
    const store = getStore();
    const link = await store.moveLink(
      code.trim(),
      groupId === null ? null : (groupId as string).trim(),
      userId
    );
    if (!link) {
      return NextResponse.json(
        { error: "No link exists with that code." },
        { status: 404 }
      );
    }
    return NextResponse.json({ link });
  } catch (err) {
    return apiError("PATCH /api/links", err, "Could not move link.");
  }
}
