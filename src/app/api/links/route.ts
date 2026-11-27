import { NextResponse, type NextRequest } from "next/server";
import { getStore, isDemoMode } from "@/lib/store";
import { checkDestination } from "@/lib/url-check";
import { SHORT_LINK_HOST } from "@/lib/short-link";
import {
  FREE_LINK_LIMIT,
  isValidChannel,
  isValidDestination,
  type Channel,
} from "@/lib/types";

export async function GET() {
  try {
    const store = getStore();
    const links = await store.listLinks();
    return NextResponse.json({ links, demo: isDemoMode() });
  } catch (err) {
    // Return JSON, never an empty 500: the dashboard shows this message
    // instead of pretending the list is empty.
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Could not load links." },
      { status: 500 }
    );
  }
}

export async function DELETE(request: NextRequest) {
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

  const { code } = body as { code?: unknown };
  if (typeof code !== "string" || code.trim().length === 0) {
    return NextResponse.json(
      { error: "code must be a non-empty string." },
      { status: 400 }
    );
  }

  try {
    const store = getStore();
    const deleted = await store.deleteLink(code.trim());
    if (!deleted) {
      return NextResponse.json(
        { error: "No link exists with that code." },
        { status: 404 }
      );
    }
    return NextResponse.json({ deleted: true, code: code.trim() });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Could not delete link." },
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

  const { destination, name, channel } = body as {
    destination?: unknown;
    name?: unknown;
    channel?: unknown;
  };

  if (!isValidDestination(destination)) {
    return NextResponse.json(
      { error: "destination must be a real http or https URL." },
      { status: 400 }
    );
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
    const existing = await store.listLinks();
    if (existing.length >= FREE_LINK_LIMIT) {
      return NextResponse.json(
        {
          error: `Free plan allows ${FREE_LINK_LIMIT} links. Upgrade to Pro for unlimited links.`,
        },
        { status: 403 }
      );
    }

    // Verify the destination is a real, reachable web page before the
    // link is created. A dead or non-page URL is refused with a plain
    // reason, and no link is stored.
    const check = await checkDestination(destination as string);
    if (!check.ok) {
      return NextResponse.json({ error: check.error }, { status: 400 });
    }

    const link = await store.createLink({
      destination: (destination as string).trim(),
      name: typeof name === "string" ? name.trim() : undefined,
      channel: channelValue,
    });

    const url = `${SHORT_LINK_HOST}/r/${link.code}`;
    return NextResponse.json(
      { code: link.code, url, link, pageTitle: check.title ?? null },
      { status: 201 }
    );
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error ? err.message : "Could not create link.",
      },
      { status: 500 }
    );
  }
}
