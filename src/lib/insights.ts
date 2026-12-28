/**
 * Deterministic insights engine (29 Dec 2026) — the 8 "bigger than a
 * tracker" features, computed with plain arithmetic. No AI/LLM is
 * involved anywhere: every number here is a count, a median, a ratio
 * or a string comparison over rows the product already records, so
 * results are reproducible and auditable. An LLM would only add
 * cost, latency and invented explanations on top of exact numbers.
 *
 * Pure functions only (no DB, no fetch) so tests cover them directly.
 */
import type { LinkRecord, SignupRecord } from "./types.ts";

export interface ActivationEvent {
  id: string;
  link_code: string;
  event_name: string;
  created_at: string;
}

export interface TagRow {
  tag: string;
  links: number;
  clicks: number;
  signups: number;
  activations: number;
  /** signups / clicks, null when no clicks yet (never fake 0%). */
  conversion: number | null;
}

function tagBreakdown(
  links: LinkRecord[],
  signups: SignupRecord[],
  events: ActivationEvent[],
  pick: (l: LinkRecord) => string
): TagRow[] {
  const byCode = new Map(links.map((l) => [l.code, l]));
  const rows = new Map<string, TagRow>();
  const rowFor = (tag: string): TagRow => {
    let r = rows.get(tag);
    if (!r) {
      r = { tag, links: 0, clicks: 0, signups: 0, activations: 0, conversion: null };
      rows.set(tag, r);
    }
    return r;
  };
  for (const l of links) {
    const r = rowFor(pick(l) || "Untagged");
    r.links += 1;
    r.clicks += l.clicks;
  }
  for (const s of signups) {
    if (!s.link_code) continue;
    const l = byCode.get(s.link_code);
    if (l) rowFor(pick(l) || "Untagged").signups += 1;
  }
  for (const e of events) {
    const l = byCode.get(e.link_code);
    if (l) rowFor(pick(l) || "Untagged").activations += 1;
  }
  const out = [...rows.values()];
  for (const r of out) r.conversion = r.clicks > 0 ? r.signups / r.clicks : null;
  // Rank by signups, then conversion, then clicks: the tag that
  // actually brought people first, not the one with vanity clicks.
  out.sort(
    (a, b) =>
      b.signups - a.signups ||
      (b.conversion ?? -1) - (a.conversion ?? -1) ||
      b.clicks - a.clicks
  );
  return out;
}

/** Feature 1: which angle / format actually converts. */
export function angleBreakdown(
  links: LinkRecord[],
  signups: SignupRecord[],
  events: ActivationEvent[]
): TagRow[] {
  return tagBreakdown(links, signups, events, (l) => (l.angle ?? "").trim());
}
export function formatBreakdown(
  links: LinkRecord[],
  signups: SignupRecord[],
  events: ActivationEvent[]
): TagRow[] {
  return tagBreakdown(links, signups, events, (l) => (l.format ?? "").trim());
}

export function median(values: number[]): number | null {
  const v = values.filter((n) => Number.isFinite(n)).sort((a, b) => a - b);
  if (v.length === 0) return null;
  const mid = Math.floor(v.length / 2);
  return v.length % 2 ? v[mid] : (v[mid - 1] + v[mid]) / 2;
}

export interface LagSummary {
  samples: number;
  medianMs: number | null;
  p90Ms: number | null;
  /** Buckets: <1m, 1m–1h, 1h–1d, 1d–7d, >7d */
  buckets: { label: string; count: number }[];
}

/** Feature 2a: click→signup lag, from the snippet's stored click time. */
export function lagSummary(signups: SignupRecord[]): LagSummary {
  const lags = signups
    .map((s) => s.lag_ms)
    .filter((n): n is number => typeof n === "number" && n >= 0);
  const defs: [string, number][] = [
    ["Under 1 min", 60_000],
    ["1 min – 1 hour", 3_600_000],
    ["1 hour – 1 day", 86_400_000],
    ["1 – 7 days", 7 * 86_400_000],
    ["Over 7 days", Infinity],
  ];
  const buckets = defs.map(([label]) => ({ label, count: 0 }));
  for (const lag of lags) {
    const i = defs.findIndex(([, cap]) => lag < cap);
    buckets[i === -1 ? buckets.length - 1 : i].count += 1;
  }
  const sorted = [...lags].sort((a, b) => a - b);
  return {
    samples: lags.length,
    medianMs: median(lags),
    p90Ms: sorted.length
      ? sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.9))]
      : null,
    buckets,
  };
}

export function formatLag(ms: number | null): string {
  if (ms === null) return "—";
  if (ms < 60_000) return `${Math.max(1, Math.round(ms / 1000))}s`;
  if (ms < 3_600_000) return `${Math.round(ms / 60_000)}m`;
  if (ms < 86_400_000) return `${(ms / 3_600_000).toFixed(1)}h`;
  return `${(ms / 86_400_000).toFixed(1)}d`;
}

export interface UnknownDay {
  day: string;
  known: number;
  unknown: number;
  /** unknown / (known+unknown), null when no signups that day. */
  unknownShare: number | null;
}

/** Feature 2b: unknown share over time. Unknown = signup on your site
 *  with no stored code (cross-device, typed URL, app store…). Only
 *  signups whose site host matches your links reach this function. */
export function unknownTrend(
  signups: SignupRecord[],
  days = 30,
  now = new Date()
): UnknownDay[] {
  const out: UnknownDay[] = [];
  const byDay = new Map<string, UnknownDay>();
  for (let i = days - 1; i >= 0; i--) {
    // UTC days throughout, matching created_at ISO strings — local
    // setDate here made the last bucket vanish near midnight IST.
    const d = new Date(now.getTime() - i * 86_400_000);
    const day = d.toISOString().slice(0, 10);
    const row = { day, known: 0, unknown: 0, unknownShare: null };
    out.push(row);
    byDay.set(day, row);
  }
  for (const s of signups) {
    const row = byDay.get(String(s.created_at).slice(0, 10));
    if (!row) continue;
    if (s.link_code) row.known += 1;
    else row.unknown += 1;
  }
  for (const r of out) {
    const total = r.known + r.unknown;
    r.unknownShare = total > 0 ? r.unknown / total : null;
  }
  return out;
}

export interface ActivationRow {
  code: string;
  name: string;
  channel: string;
  clicks: number;
  signups: number;
  activations: number;
  /** activations / signups, null when no signups yet. */
  activationRate: number | null;
}

/** Feature 3: rank posts by activated users, not raw signups. */
export function activationRanking(
  links: LinkRecord[],
  signups: SignupRecord[],
  events: ActivationEvent[]
): ActivationRow[] {
  const rows = links.map((l) => ({
    code: l.code,
    name: l.name || l.code,
    channel: l.channel,
    clicks: l.clicks,
    signups: signups.filter((s) => s.link_code === l.code).length,
    activations: events.filter((e) => e.link_code === l.code).length,
    activationRate: null as number | null,
  }));
  for (const r of rows) {
    r.activationRate = r.signups > 0 ? Math.min(1, r.activations / r.signups) : null;
  }
  rows.sort(
    (a, b) => b.activations - a.activations || b.signups - a.signups || b.clicks - a.clicks
  );
  return rows;
}

const CHANNEL_ALIASES: Record<string, string> = {
  instagram: "Instagram", insta: "Instagram", ig: "Instagram", reel: "Instagram", reels: "Instagram",
  x: "X", twitter: "X", tweet: "X",
  reddit: "Reddit",
  youtube: "YouTube", yt: "YouTube", short: "YouTube", shorts: "YouTube",
  google: "Other", search: "Other", friend: "Other", other: "Other",
};

/** Normalize a free-text "how did you hear about us" answer to a channel. */
export function normalizeSelfReport(raw: string): string | null {
  const key = raw.trim().toLowerCase().replace(/[^a-z ]/g, "").split(/\s+/)[0] ?? "";
  return CHANNEL_ALIASES[key] ?? (raw.trim() ? "Other" : null);
}

export interface MismatchSummary {
  /** Signups where the site passed a self-report answer. */
  reported: number;
  matched: number;
  mismatched: number;
  /** mismatched / reported, null when nothing reported yet. */
  mismatchRate: number | null;
  /** "said X, actually Y" counts, biggest first. */
  pairs: { said: string; actual: string; count: number }[];
}

/** Feature 4: self-report vs tracked channel. Only counts signups
 *  where the site explicitly passed the answer (the snippet never
 *  reads input values, so it cannot harvest the field itself). */
export function mismatchSummary(
  links: LinkRecord[],
  signups: SignupRecord[]
): MismatchSummary {
  const byCode = new Map(links.map((l) => [l.code, l]));
  let reported = 0, matched = 0, mismatched = 0;
  const pairs = new Map<string, { said: string; actual: string; count: number }>();
  for (const s of signups) {
    if (!s.self_report || !s.link_code) continue;
    const link = byCode.get(s.link_code);
    if (!link) continue;
    const said = normalizeSelfReport(s.self_report);
    if (!said) continue;
    reported += 1;
    if (said === link.channel) matched += 1;
    else {
      mismatched += 1;
      const key = `${said}→${link.channel}`;
      const p = pairs.get(key) ?? { said, actual: link.channel, count: 0 };
      p.count += 1;
      pairs.set(key, p);
    }
  }
  return {
    reported,
    matched,
    mismatched,
    mismatchRate: reported > 0 ? mismatched / reported : null,
    pairs: [...pairs.values()].sort((a, b) => b.count - a.count),
  };
}

/** Feature 5: which link a stable bio URL points at right now.
 *  "latest" = newest link; "rotate" = cycles daily through links so
 *  one bio slot tests every post over time. Deterministic by date. */
export function pickBioLink(
  links: LinkRecord[],
  mode: "latest" | "rotate",
  now = new Date()
): LinkRecord | null {
  if (links.length === 0) return null;
  const sorted = [...links].sort((a, b) => b.created_at.localeCompare(a.created_at));
  if (mode === "latest" || sorted.length === 1) return sorted[0];
  const dayNumber = Math.floor(now.getTime() / 86_400_000);
  return sorted[dayNumber % sorted.length];
}

export interface WeeklyReport {
  from: string;
  to: string;
  signups: number;
  prevSignups: number;
  unknown: number;
  unknownShare: number | null;
  activations: number;
  medianLagMs: number | null;
  topPosts: { name: string; channel: string; signups: number; activations: number }[];
  deadPosts: { name: string; channel: string; clicks: number }[];
  markdown: string;
}

/** Feature 6: weekly report. Pure text generation — sending needs an
 *  email/webhook provider, which the caller wires only if configured. */
export function weeklyReport(
  links: LinkRecord[],
  signups: SignupRecord[],
  events: ActivationEvent[],
  now = new Date()
): WeeklyReport {
  const to = now;
  const from = new Date(now.getTime() - 7 * 86_400_000);
  const prevFrom = new Date(now.getTime() - 14 * 86_400_000);
  const inWindow = (iso: string, a: Date, b: Date) => {
    const t = new Date(iso).getTime();
    // Inclusive end: a signup in the same millisecond as "now" counts.
    return t >= a.getTime() && t <= b.getTime();
  };
  const week = signups.filter((s) => inWindow(s.created_at, from, to));
  const prev = signups.filter((s) =>
    inWindow(s.created_at, prevFrom, new Date(from.getTime() - 1))
  );
  const known = week.filter((s) => s.link_code);
  const unknown = week.length - known.length;
  const weekEvents = events.filter((e) => inWindow(e.created_at, from, to));
  const ranking = activationRanking(links, known, weekEvents);
  const topPosts = ranking
    .filter((r) => r.signups > 0)
    .slice(0, 5)
    .map((r) => ({ name: r.name, channel: r.channel, signups: r.signups, activations: r.activations }));
  const deadPosts = links
    .filter((l) => l.clicks >= 20 && !known.some((s) => s.link_code === l.code))
    .sort((a, b) => b.clicks - a.clicks)
    .slice(0, 5)
    .map((l) => ({ name: l.name || l.code, channel: l.channel, clicks: l.clicks }));
  const lag = lagSummary(known);
  const unknownShare = week.length > 0 ? unknown / week.length : null;
  const pct = (n: number | null) => (n === null ? "—" : `${Math.round(n * 100)}%`);
  const delta = week.length - prev.length;
  const lines = [
    `# SignupSleuth weekly report`,
    `${from.toISOString().slice(0, 10)} → ${to.toISOString().slice(0, 10)}`,
    ``,
    `- Signups: ${week.length} (${delta >= 0 ? "+" : ""}${delta} vs previous week)`,
    `- Unknown source: ${unknown} (${pct(unknownShare)})`,
    `- Activations: ${weekEvents.length}`,
    `- Median click→signup lag: ${formatLag(lag.medianMs)} (${lag.samples} samples)`,
    ``,
    `## Top posts by signups`,
    ...(topPosts.length
      ? topPosts.map((p, i) => `${i + 1}. ${p.name} (${p.channel}) — ${p.signups} signups, ${p.activations} activated`)
      : ["No signups this week."]),
    ``,
    `## Dead posts (20+ clicks, 0 signups this week)`,
    ...(deadPosts.length
      ? deadPosts.map((p) => `- ${p.name} (${p.channel}) — ${p.clicks} clicks, kill or rework the angle`)
      : ["None. Every clicked post converted at least once."]),
  ];
  return {
    from: from.toISOString(),
    to: to.toISOString(),
    signups: week.length,
    prevSignups: prev.length,
    unknown,
    unknownShare,
    activations: weekEvents.length,
    medianLagMs: lag.medianMs,
    topPosts,
    deadPosts,
    markdown: lines.join("\n"),
  };
}

export type HealthStatus = "up" | "down" | "unknown";

/** Feature 7: classify one health probe. 2xx/3xx = up; 4xx/5xx or a
 *  failed fetch = down. Bot-blocks (403/429) are "unknown", never a
 *  false down alarm. */
export function classifyHealth(httpStatus: number | null): HealthStatus {
  if (httpStatus === null) return "down";
  if (httpStatus >= 200 && httpStatus < 400) return "up";
  if (httpStatus === 403 || httpStatus === 429) return "unknown";
  return "down";
}

export interface CompetitorSnapshot {
  status: HealthStatus;
  httpStatus: number | null;
  title: string;
  signupUrl: string | null;
  checkedAt: string;
}

/** Feature 8: what changed on a competitor's public homepage since
 *  the last snapshot. Honest scope: public page only — their traffic
 *  and signups are unknowable and never claimed. */
export function competitorChanges(
  prev: CompetitorSnapshot | null,
  next: CompetitorSnapshot
): string[] {
  if (!prev) return ["First snapshot recorded."];
  const changes: string[] = [];
  if (prev.status !== next.status) changes.push(`Status ${prev.status} → ${next.status}.`);
  if (prev.title !== next.title && next.title)
    changes.push(`Headline/title changed to “${next.title}”.`);
  if (!prev.signupUrl && next.signupUrl) changes.push(`Signup page appeared: ${next.signupUrl}`);
  if (prev.signupUrl && !next.signupUrl) changes.push("Signup link disappeared from homepage.");
  if (prev.signupUrl && next.signupUrl && prev.signupUrl !== next.signupUrl)
    changes.push(`Signup page moved: ${prev.signupUrl} → ${next.signupUrl}`);
  return changes.length ? changes : ["No change since last check."];
}
