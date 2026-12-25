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
  const candidates = [
    `${base}_1`,
    `${base}_2`,
    `${base}_3`,
    `${base}1`,
    `${base}_x`,
    `the_${base}`,
    `${base}_hq`,
    `${base}2026`,
    `${base}_official`,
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
          "Username can only use letters, numbers and underscores, 3 to 64 characters.",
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
