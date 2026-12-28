/**
 * Link-down + competitor monitoring (29 Dec 2026). Every fetch goes
 * through checkDestination, so the full SSRF guard (private ranges,
 * encoded IPs, per-hop redirect validation, DoH rebinding check)
 * applies to health probes and competitor pages exactly as it does
 * to link creation. No new fetch path is introduced.
 */
import { checkDestination, findSignupAnchors } from "./url-check.ts";
import { classifyHealth, type CompetitorSnapshot } from "./insights.ts";
import type { Store } from "./store.ts";
import { logStructured } from "./api-log.ts";

export interface HealthProbe {
  code: string;
  status: "up" | "down" | "unknown";
  httpStatus: number | null;
  previousStatus: string | null;
}

/** Probe every destination the user links to (deduped by URL). */
export async function checkUserLinkHealth(
  store: Store,
  userId: string
): Promise<HealthProbe[]> {
  const [links, previous] = await Promise.all([
    store.listLinks(userId),
    store.listLinkHealth(userId),
  ]);
  const prevByCode = new Map(previous.map((h) => [h.code, h.status]));
  const byDestination = new Map<string, typeof links>();
  for (const link of links) {
    const group = byDestination.get(link.destination) ?? [];
    group.push(link);
    byDestination.set(link.destination, group);
  }
  const probes: HealthProbe[] = [];
  for (const [destination, group] of byDestination) {
    const result = await checkDestination(destination, { timeoutMs: 8000 });
    const httpStatus = result.status ?? null;
    // A fetch that never got an HTTP answer = down; bot-blocks are
    // "unknown" so a 403 wall never pages the owner falsely.
    const status = result.ok ? "up" : classifyHealth(httpStatus);
    for (const link of group) {
      await store.saveLinkHealth(link.code, status, httpStatus);
      probes.push({
        code: link.code,
        status,
        httpStatus,
        previousStatus: prevByCode.get(link.code) ?? null,
      });
    }
  }
  return probes;
}

/** Snapshot one competitor's public homepage. */
export async function snapshotCompetitor(url: string): Promise<CompetitorSnapshot> {
  const result = await checkDestination(url, { timeoutMs: 8000 });
  const httpStatus = result.status ?? null;
  const status = result.ok ? "up" : classifyHealth(httpStatus);
  let signupUrl: string | null = null;
  if (result.html) {
    try {
      const anchors = findSignupAnchors(result.html, new URL(result.finalUrl ?? url));
      signupUrl = anchors[0] ?? null;
    } catch {
      signupUrl = null;
    }
  }
  return {
    status,
    httpStatus,
    title: (result.title ?? "").slice(0, 200),
    signupUrl,
    checkedAt: new Date().toISOString(),
  };
}

export async function checkUserCompetitors(
  store: Store,
  userId: string
): Promise<number> {
  const competitors = await store.listCompetitors(userId);
  for (const competitor of competitors) {
    const snap = await snapshotCompetitor(competitor.url);
    await store.saveCompetitorSnapshot(competitor.id, {
      status: snap.status,
      http_status: snap.httpStatus,
      title: snap.title,
      signup_url: snap.signupUrl,
    });
  }
  return competitors.length;
}

/**
 * POST a JSON alert to the user's webhook. The URL was validated as
 * https at save time; the fetch is timeout-bounded and failures are
 * logged, never thrown into the caller's path. Returns whether the
 * receiver accepted it — callers must not claim "alert sent" on false.
 */
export async function sendWebhook(
  url: string,
  payload: Record<string, unknown>
): Promise<boolean> {
  if (!url) return false;
  try {
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(8000),
      redirect: "manual",
    });
    return res.status >= 200 && res.status < 300;
  } catch (err) {
    logStructured(
      "warn",
      "monitor.sendWebhook",
      err instanceof Error ? err.message : "webhook failed"
    );
    return false;
  }
}

/**
 * Weekly report email via Resend, only when fully configured
 * (RESEND_API_KEY + REPORT_FROM_EMAIL). Without a provider this
 * returns "not_configured" — the report still exists in-app and via
 * webhook; nothing pretends an email was sent.
 */
export async function sendReportEmail(
  to: string,
  markdown: string
): Promise<"sent" | "not_configured" | "failed"> {
  const key = process.env.RESEND_API_KEY;
  const from = process.env.REPORT_FROM_EMAIL;
  if (!key || !from || !to) return "not_configured";
  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${key}`,
      },
      body: JSON.stringify({
        from,
        to: [to],
        subject: "Your SignupSleuth weekly report",
        text: markdown,
      }),
      signal: AbortSignal.timeout(10_000),
    });
    return res.ok ? "sent" : "failed";
  } catch {
    return "failed";
  }
}

/** Primary email for a Clerk user, via the Backend API (server only). */
export async function clerkUserEmail(userId: string): Promise<string | null> {
  const secret = process.env.CLERK_SECRET_KEY;
  if (!secret) return null;
  try {
    const res = await fetch(`https://api.clerk.com/v1/users/${userId}`, {
      headers: { Authorization: `Bearer ${secret}` },
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as {
      primary_email_address_id?: string;
      email_addresses?: { id: string; email_address: string }[];
    };
    const primary = data.email_addresses?.find(
      (e) => e.id === data.primary_email_address_id
    );
    return primary?.email_address ?? data.email_addresses?.[0]?.email_address ?? null;
  } catch {
    return null;
  }
}
