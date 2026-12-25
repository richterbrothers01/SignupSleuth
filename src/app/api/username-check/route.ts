import { NextResponse, type NextRequest } from "next/server";
import { clerkClient } from "@clerk/nextjs/server";
import { USERNAME_RE, validatedUsername } from "@/lib/username";
import { apiError } from "@/lib/api-log";
import {
  checkRateLimit,
  clientIp,
  rateLimitResponse,
} from "@/lib/rate-limit";

/**
 * GET /api/username-check?username=<name>
 *
 * Checks whether a username is already taken in Clerk, and when it is,
 * returns available alternatives. Uses the Clerk Backend API (secret key,
 * server-side only), so it can see every user in the instance. It never
 * returns any user data, only availability and suggestions.
 *
 * Rate-limited per IP (username enumeration) and checked against the
 * normalized form (NFKC + lowercase, non-ASCII/confusables rejected —
 * see lib/username.ts), so case or lookalike variants of a taken name
 * are never reported available.
 */

function suggestionsFor(base: string): string[] {
  // Letters/numbers only, 3-20 chars (see lib/username.ts): suffixes
  // carry no underscores or other specials.
  const candidates = [
    `${base}1`,
    `${base}2`,
    `${base}3`,
    `${base}x`,
    `the${base}`,
    `${base}hq`,
    `${base}2026`,
    `${base}official`,
    `${base}01`,
  ];
  return candidates.filter((c) => USERNAME_RE.test(c));
}

export async function GET(request: NextRequest) {
  const ip = clientIp(request);
  const perIp = checkRateLimit(`username-check:ip:${ip}`, 20, 60_000);
  if (!perIp.allowed) return rateLimitResponse(perIp.retryAfterSeconds);

  const username = validatedUsername(
    request.nextUrl.searchParams.get("username") ?? ""
  );
  if (!username) {
    return NextResponse.json(
      {
        error:
          "Username must be 3 to 20 characters, letters and numbers only. No spaces or special characters.",
      },
      { status: 400 }
    );
  }
  if (!process.env.CLERK_SECRET_KEY) {
    return NextResponse.json(
      { error: "Username check is not available right now." },
      { status: 503 }
    );
  }
  try {
    const client = await clerkClient();
    const first = await client.users.getUserList({ username: [username] });
    const isTaken = first.totalCount > 0;

    let suggestions: string[] = [];
    if (isTaken) {
      const candidates = suggestionsFor(username);
      if (candidates.length > 0) {
        const res = await client.users.getUserList({ username: candidates });
        const taken = new Set(
          (res.data ?? [])
            .map((u) => u.username?.toLowerCase())
            .filter((u): u is string => Boolean(u))
        );
        suggestions = candidates.filter((c) => !taken.has(c)).slice(0, 5);
      }
    }

    return NextResponse.json({
      username,
      available: !isTaken,
      suggestions,
    });
  } catch (err) {
    return apiError(
      "GET /api/username-check",
      err,
      "Could not check username."
    );
  }
}
