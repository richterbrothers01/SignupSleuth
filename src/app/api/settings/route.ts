import { NextResponse, type NextRequest } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { getStore, type UserSettings } from "@/lib/store";
import { apiError, logApiError } from "@/lib/api-log";

/**
 * Per-account settings (custom subdomain, signup pings), stored
 * server-side in the `settings` table keyed by Clerk user id.
 *
 * Both handlers require a Clerk session — no session → 401, no data.
 * A new account reads the defaults (empty subdomain, both pings off);
 * it can never see another account's settings. (28 Nov 2026: these
 * values used to live in the browser's localStorage, which is
 * per-browser, not per-account — a new account in the same browser saw
 * the old account's settings.)
 */

const SUBDOMAIN_RE = /^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?$/;

function validSettings(body: unknown): UserSettings | string {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return "Request body must be an object.";
  }
  // Whitelist: only these three fields are read. Extra fields (role,
  // plan, admin, userId, __proto__, …) are ignored, never merged into
  // the settings object — the result below is built field by field.
  const { subdomain, emailPing, slackPing, alertWebhookUrl, weeklyReport } = body as {
    subdomain?: unknown;
    emailPing?: unknown;
    slackPing?: unknown;
    alertWebhookUrl?: unknown;
    weeklyReport?: unknown;
  };
  if (subdomain !== undefined && typeof subdomain !== "string") {
    return "subdomain must be a string.";
  }
  const sub = typeof subdomain === "string" ? subdomain.trim().toLowerCase() : "";
  if (sub.length > 0 && !SUBDOMAIN_RE.test(sub)) {
    return "Subdomain can only use lowercase letters, numbers and hyphens, and must start and end with a letter or number.";
  }
  if (emailPing !== undefined && typeof emailPing !== "boolean") {
    return "emailPing must be true or false.";
  }
  if (slackPing !== undefined && typeof slackPing !== "boolean") {
    return "slackPing must be true or false.";
  }
  if (alertWebhookUrl !== undefined && typeof alertWebhookUrl !== "string") {
    return "alertWebhookUrl must be a string.";
  }
  const webhook = typeof alertWebhookUrl === "string" ? alertWebhookUrl.trim() : "";
  if (webhook) {
    try {
      const u = new URL(webhook);
      if (u.protocol !== "https:") return "Webhook URL must start with https://";
    } catch {
      return "Webhook URL is not a valid URL.";
    }
    if (webhook.length > 500) return "Webhook URL is too long.";
  }
  if (weeklyReport !== undefined && typeof weeklyReport !== "boolean") {
    return "weeklyReport must be true or false.";
  }
  return {
    subdomain: sub,
    emailPing: emailPing === true,
    slackPing: slackPing === true,
    alertWebhookUrl: webhook,
    weeklyReport: weeklyReport === true,
  };
}

export async function GET() {
  let userId: string | null;
  try {
    ({ userId } = await auth());
  } catch (err) {
    logApiError("GET /api/settings (auth)", err);
    userId = null;
  }
  if (!userId) {
    return NextResponse.json(
      { error: "You need to be signed in." },
      { status: 401 }
    );
  }
  try {
    const store = getStore();
    const settings = await store.getUserSettings(userId);
    return NextResponse.json({ settings });
  } catch (err) {
    return apiError("GET /api/settings", err, "Could not load settings.");
  }
}

export async function PUT(request: NextRequest) {
  let userId: string | null;
  try {
    ({ userId } = await auth());
  } catch (err) {
    logApiError("PUT /api/settings (auth)", err);
    userId = null;
  }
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

  const parsed = validSettings(body);
  if (typeof parsed === "string") {
    return NextResponse.json({ error: parsed }, { status: 400 });
  }

  try {
    const store = getStore();
    // Merge with the stored row so a partial save (one toggle) never
    // wipes the other values.
    const current = await store.getUserSettings(userId);
    const merged: UserSettings = {
      subdomain:
        (body as { subdomain?: unknown }).subdomain === undefined
          ? current.subdomain
          : parsed.subdomain,
      emailPing:
        (body as { emailPing?: unknown }).emailPing === undefined
          ? current.emailPing
          : parsed.emailPing,
      slackPing:
        (body as { slackPing?: unknown }).slackPing === undefined
          ? current.slackPing
          : parsed.slackPing,
      alertWebhookUrl:
        (body as { alertWebhookUrl?: unknown }).alertWebhookUrl === undefined
          ? current.alertWebhookUrl
          : parsed.alertWebhookUrl,
      weeklyReport:
        (body as { weeklyReport?: unknown }).weeklyReport === undefined
          ? current.weeklyReport
          : parsed.weeklyReport,
    };
    const settings = await store.saveUserSettings(userId, merged);
    return NextResponse.json({ settings });
  } catch (err) {
    return apiError("PUT /api/settings", err, "Could not save settings.");
  }
}
