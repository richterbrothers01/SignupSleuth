import { NextResponse, type NextRequest } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { getStore, isDemoMode } from "@/lib/store";
import { apiError, logApiError } from "@/lib/api-log";
import { checkRateLimit, rateLimitResponse } from "@/lib/rate-limit";
import { isValidDestination } from "@/lib/types";
import { normalizeDestinationInput } from "@/lib/url-check";
import {
  checkUserCompetitors,
  checkUserLinkHealth,
  sendWebhook,
} from "@/lib/monitor";
import { weeklyReport } from "@/lib/insights";

/**
 * Insights bundle + actions (29 Dec 2026): angle/format tags, lag,
 * unknown trend, activation, mismatch, bio links, weekly report,
 * link health, competitors. Auth required; every store call is
 * scoped to the caller's userId. Deterministic math only — no AI.
 */
async function requireUserId(): Promise<string | null> {
  try {
    const { userId } = await auth();
    return userId;
  } catch (err) {
    logApiError("auth", err);
    return null;
  }
}

const SLUG_RE = /^[a-z0-9]([a-z0-9-]{1,30}[a-z0-9])?$/;
const RESERVED_SLUGS = new Set([
  "api", "dashboard", "analytics", "insights", "groups", "settings",
  "login", "signup", "r", "bio", "admin", "www",
]);

export async function GET() {
  const userId = await requireUserId();
  if (!userId) {
    return NextResponse.json({ error: "You need to be signed in." }, { status: 401 });
  }
  try {
    const store = getStore();
    const [links, signups, activations, bioLinks, competitors, snapshots, health, settings] =
      await Promise.all([
        store.listLinks(userId),
        store.listSignups(userId, { limit: 1000, offset: 0 }),
        store.listActivations(userId),
        store.listBioLinks(userId),
        store.listCompetitors(userId),
        store.listCompetitorSnapshots(userId),
        store.listLinkHealth(userId),
        store.getUserSettings(userId),
      ]);
    return NextResponse.json({
      links,
      signups,
      activations,
      bioLinks,
      competitors,
      snapshots,
      health,
      settings: {
        alertWebhookUrl: settings.alertWebhookUrl,
        weeklyReport: settings.weeklyReport,
      },
      report: weeklyReport(links, signups, activations),
      emailConfigured: Boolean(
        process.env.RESEND_API_KEY && process.env.REPORT_FROM_EMAIL
      ),
      demo: isDemoMode(),
    });
  } catch (err) {
    return apiError("GET /api/insights", err, "Could not load insights.");
  }
}

export async function POST(request: NextRequest) {
  const userId = await requireUserId();
  if (!userId) {
    return NextResponse.json({ error: "You need to be signed in." }, { status: 401 });
  }
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Request body must be valid JSON." }, { status: 400 });
  }
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return NextResponse.json({ error: "Request body must be an object." }, { status: 400 });
  }
  const { action } = body as { action?: unknown };
  const store = getStore();

  try {
    switch (action) {
      case "createBio": {
        const { slug, mode, groupId } = body as {
          slug?: unknown; mode?: unknown; groupId?: unknown;
        };
        const slugValue = typeof slug === "string" ? slug.trim().toLowerCase() : "";
        if (!SLUG_RE.test(slugValue) || RESERVED_SLUGS.has(slugValue)) {
          return NextResponse.json(
            { error: "Slug must be 3–32 lowercase letters, numbers or hyphens." },
            { status: 400 }
          );
        }
        const existing = await store.listBioLinks(userId);
        if (existing.length >= 5) {
          return NextResponse.json(
            { error: "Free plan allows 5 bio links." },
            { status: 403 }
          );
        }
        try {
          const bio = await store.createBioLink(
            userId,
            slugValue,
            mode === "rotate" ? "rotate" : "latest",
            typeof groupId === "string" && groupId ? groupId : null
          );
          return NextResponse.json({ bio }, { status: 201 });
        } catch (err) {
          const message = err instanceof Error ? err.message : "";
          if (/unique|duplicate|taken/i.test(message)) {
            return NextResponse.json({ error: "That bio slug is taken." }, { status: 409 });
          }
          throw err;
        }
      }
      case "deleteBio": {
        const { id } = body as { id?: unknown };
        if (typeof id !== "string" || !id) {
          return NextResponse.json({ error: "id is required." }, { status: 400 });
        }
        const deleted = await store.deleteBioLink(id, userId);
        return deleted
          ? NextResponse.json({ deleted: true })
          : NextResponse.json({ error: "No bio link with that id." }, { status: 404 });
      }
      case "addCompetitor": {
        const { name, url } = body as { name?: unknown; url?: unknown };
        const nameValue = typeof name === "string" ? name.trim().slice(0, 60) : "";
        const urlValue =
          typeof url === "string" ? normalizeDestinationInput(url) : "";
        if (!nameValue || !isValidDestination(urlValue)) {
          return NextResponse.json(
            { error: "Give a name and a valid site domain." },
            { status: 400 }
          );
        }
        const existing = await store.listCompetitors(userId);
        if (existing.length >= 10) {
          return NextResponse.json(
            { error: "Free plan allows 10 competitors." },
            { status: 403 }
          );
        }
        const competitor = await store.createCompetitor(userId, nameValue, urlValue);
        // First snapshot immediately, so the card is never empty.
        await checkUserCompetitors(store, userId).catch(() => 0);
        return NextResponse.json({ competitor }, { status: 201 });
      }
      case "deleteCompetitor": {
        const { id } = body as { id?: unknown };
        if (typeof id !== "string" || !id) {
          return NextResponse.json({ error: "id is required." }, { status: 400 });
        }
        const deleted = await store.deleteCompetitor(id, userId);
        return deleted
          ? NextResponse.json({ deleted: true })
          : NextResponse.json({ error: "No competitor with that id." }, { status: 404 });
      }
      case "checkHealth": {
        const limit = checkRateLimit(`health:user:${userId}`, 6, 60_000);
        if (!limit.allowed) return rateLimitResponse(limit.retryAfterSeconds);
        const probes = await checkUserLinkHealth(store, userId);
        // Alert only on a fresh down transition, only if a webhook
        // is configured; report honestly whether it was accepted.
        const settings = await store.getUserSettings(userId);
        const newlyDown = probes.filter(
          (p) => p.status === "down" && p.previousStatus !== "down"
        );
        let alertSent = false;
        if (newlyDown.length > 0 && settings.alertWebhookUrl) {
          alertSent = await sendWebhook(settings.alertWebhookUrl, {
            type: "link_down",
            codes: newlyDown.map((p) => p.code),
            at: new Date().toISOString(),
          });
        }
        return NextResponse.json({ probes, alertSent });
      }
      case "checkCompetitors": {
        const limit = checkRateLimit(`competitors:user:${userId}`, 6, 60_000);
        if (!limit.allowed) return rateLimitResponse(limit.retryAfterSeconds);
        const checked = await checkUserCompetitors(store, userId);
        return NextResponse.json({ checked });
      }
      case "sendReportWebhook": {
        const settings = await store.getUserSettings(userId);
        if (!settings.alertWebhookUrl) {
          return NextResponse.json(
            { error: "Add a webhook URL first." },
            { status: 400 }
          );
        }
        const [links, signups, activations] = await Promise.all([
          store.listLinks(userId),
          store.listSignups(userId, { limit: 1000, offset: 0 }),
          store.listActivations(userId),
        ]);
        const report = weeklyReport(links, signups, activations);
        const sent = await sendWebhook(settings.alertWebhookUrl, {
          type: "weekly_report",
          markdown: report.markdown,
          signups: report.signups,
          unknownShare: report.unknownShare,
        });
        return NextResponse.json({ sent });
      }
      default:
        return NextResponse.json({ error: "Unknown action." }, { status: 400 });
    }
  } catch (err) {
    return apiError("POST /api/insights", err, "That action failed. Try again.");
  }
}
