"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { TrendingUp } from "lucide-react";
import {
  PolarAngleAxis,
  PolarGrid,
  Radar,
  RadarChart,
  ResponsiveContainer,
  Tooltip,
} from "recharts";
import CopyButton from "@/components/dashboard/CopyButton";
import { RevealLine, RollingNumber } from "@/components/dashboard/MobileHero";
import { ANGLE_PRESETS, FORMAT_PRESETS, type LinkRecord, type SignupRecord } from "@/lib/types";
import {
  activationRanking,
  angleBreakdown,
  competitorChanges,
  formatBreakdown,
  formatLag,
  lagSummary,
  mismatchSummary,
  pickBioLink,
  unknownTrend,
  type ActivationEvent,
  type TagRow,
} from "@/lib/insights";

interface BioLink {
  id: string;
  slug: string;
  mode: "latest" | "rotate";
  group_id: string | null;
  created_at: string;
}
interface Competitor {
  id: string;
  name: string;
  url: string;
  created_at: string;
}
interface Snapshot {
  id: string;
  competitor_id: string;
  status: string;
  http_status: number | null;
  title: string;
  signup_url: string | null;
  checked_at: string;
}
interface Health {
  code: string;
  status: string;
  http_status: number | null;
  checked_at: string;
  consecutive_failures: number;
  last_ok_at: string | null;
}
interface Bundle {
  links: LinkRecord[];
  signups: SignupRecord[];
  activations: ActivationEvent[];
  bioLinks: BioLink[];
  competitors: Competitor[];
  snapshots: Snapshot[];
  health: Health[];
  settings: { alertWebhookUrl: string; weeklyReport: boolean };
  report: { markdown: string; signups: number };
  emailConfigured: boolean;
  demo: boolean;
}

const SPRING = { type: "spring", stiffness: 320, damping: 28 } as const;
const CARD =
  "rounded-2xl border border-white/10 bg-white/[0.03] p-5 backdrop-blur-sm sm:p-6";
const INPUT =
  "w-full rounded-lg border border-white/10 bg-white/5 px-4 py-2.5 text-sm text-white placeholder:text-white/30 focus:border-primary/60 focus:outline-none";
const BTN =
  "rounded-lg bg-primary px-4 py-2.5 font-mono text-[11px] font-bold tracking-widest text-[#101010] uppercase transition-all duration-200 hover:bg-primary/90 active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-40";
const GHOST =
  "rounded-lg border border-white/15 bg-white/[0.04] px-4 py-2.5 font-mono text-[11px] font-bold tracking-widest text-white/80 uppercase transition-all duration-200 hover:border-white/30 hover:text-white active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-40";

function Section({
  title,
  sub,
  delay,
  children,
  action,
}: {
  title: string;
  sub: string;
  delay: number;
  children: React.ReactNode;
  action?: React.ReactNode;
}) {
  return (
    <motion.section
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35, delay, ease: [0.22, 1, 0.36, 1] }}
      className={CARD}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold tracking-tight">{title}</h2>
          <p className="mt-0.5 max-w-xl text-xs leading-relaxed text-white/50">
            {sub}
          </p>
        </div>
        {action}
      </div>
      <div className="mt-4">{children}</div>
    </motion.section>
  );
}

function Bar({ value, max, tone = "bg-primary" }: { value: number; max: number; tone?: string }) {
  const pct = max > 0 ? Math.max(2, (value / max) * 100) : 0;
  return (
    <div className="h-2 flex-1 overflow-hidden rounded-full bg-white/[0.06]">
      <motion.div
        initial={{ scaleX: 0 }}
        animate={{ scaleX: pct / 100 }}
        transition={SPRING}
        className={`h-full w-full origin-left rounded-full ${tone}`}
      />
    </div>
  );
}

function TagTable({ rows, empty }: { rows: TagRow[]; empty: string }) {
  const max = Math.max(1, ...rows.map((r) => r.signups));
  if (rows.length === 0 || rows.every((r) => r.tag === "Untagged")) {
    return <p className="text-sm text-white/50">{empty}</p>;
  }
  return (
    <ul className="space-y-3">
      {rows.map((r) => (
        <li key={r.tag} className="flex items-center gap-3">
          <span className="w-28 shrink-0 truncate text-sm font-bold">{r.tag}</span>
          <Bar value={r.signups} max={max} />
          <span className="w-40 shrink-0 text-right font-mono text-xs text-white/60">
            <span className="font-bold text-primary">{r.signups}</span> signups ·{" "}
            {r.conversion === null ? "—" : `${(r.conversion * 100).toFixed(1)}%`}
          </span>
        </li>
      ))}
    </ul>
  );
}


/** Angles (green gradient rising from centre) vs formats (deep green),
 *  adapted from the user's shadcn radar-chart custom-label example. */
function AngleFormatRadar({ angles, formats }: { angles: TagRow[]; formats: TagRow[] }) {
  const angleMap = new Map(angles.filter((r) => r.tag !== "Untagged").map((r) => [r.tag, r.signups]));
  const formatMap = new Map(formats.filter((r) => r.tag !== "Untagged").map((r) => [r.tag, r.signups]));
  const labels = [...new Set([...angleMap.keys(), ...formatMap.keys()])]
    .sort((a, b) => Math.max(angleMap.get(b) ?? 0, formatMap.get(b) ?? 0) - Math.max(angleMap.get(a) ?? 0, formatMap.get(a) ?? 0))
    .slice(0, 6);
  const axes = labels.length >= 3 ? labels : [...ANGLE_PRESETS.slice(0, 3), ...FORMAT_PRESETS.slice(0, 3)];
  const chartData = axes.map((label) => ({
    label,
    angles: angleMap.get(label) ?? 0,
    formats: formatMap.get(label) ?? 0,
  }));
  const total = chartData.reduce((s, d) => s + d.angles + d.formats, 0);
  return (
    <div>
      <div className="flex flex-wrap gap-4 text-xs font-bold">
        <span className="flex items-center gap-2"><span className="h-2.5 w-2.5 rounded-full bg-[#a3ff12]" />Angles that convert</span>
        <span className="flex items-center gap-2"><span className="h-2.5 w-2.5 rounded-full bg-[#14532d] ring-1 ring-[#22c55e]" />Formats that convert</span>
      </div>
      <div className="mx-auto mt-2 aspect-square max-h-[340px] w-full">
        <ResponsiveContainer width="100%" height="100%">
          <RadarChart data={chartData} margin={{ top: 24, right: 28, bottom: 24, left: 28 }}>
            <defs>
              <radialGradient id="angleRise" cx="50%" cy="50%" r="65%">
                <stop offset="0%" stopColor="#a3ff12" stopOpacity={0.9} />
                <stop offset="45%" stopColor="#65a30d" stopOpacity={0.55} />
                <stop offset="100%" stopColor="#a3ff12" stopOpacity={0.1} />
              </radialGradient>
              <radialGradient id="formatDeep" cx="50%" cy="50%" r="65%">
                <stop offset="0%" stopColor="#052e16" stopOpacity={0.95} />
                <stop offset="100%" stopColor="#14532d" stopOpacity={0.65} />
              </radialGradient>
            </defs>
            <Tooltip contentStyle={{ background: "#171717", border: "1px solid rgba(255,255,255,0.1)", borderRadius: 12, fontSize: 12, color: "#fff" }} />
            <PolarGrid stroke="rgba(128,128,128,0.25)" />
            <PolarAngleAxis
              dataKey="label"
              tick={({ x, y, textAnchor, index, ...props }: any) => {
                const d = chartData[index];
                const yValue = typeof y === "number" ? y : 0;
                if (!d) return <g />;
                return (
                  <text x={x} y={yValue + (index === 0 ? -10 : 0)} textAnchor={textAnchor} fontSize={13} fontWeight={600} fill="currentColor" {...props}>
                    <tspan fill="#a3ff12">{d.angles}</tspan>
                    <tspan opacity={0.5}>/</tspan>
                    <tspan fill="#22c55e">{d.formats}</tspan>
                    <tspan x={x} dy="1rem" fontSize={12} opacity={0.65}>{d.label}</tspan>
                  </text>
                );
              }}
            />
            <Radar dataKey="angles" name="Angles" stroke="#a3ff12" strokeWidth={2} fill="url(#angleRise)" fillOpacity={0.85} isAnimationActive animationDuration={900} />
            <Radar dataKey="formats" name="Formats" stroke="#16a34a" strokeWidth={2} fill="url(#formatDeep)" fillOpacity={0.75} isAnimationActive animationDuration={900} />
          </RadarChart>
        </ResponsiveContainer>
      </div>
      <p className="flex items-center justify-center gap-2 text-center text-sm font-semibold">
        {total > 0 ? <><TrendingUp className="h-4 w-4 text-primary" /> {total} tagged signups shaping this chart</> : "Tag angles and formats on your next links and this chart fills in."}
      </p>
      <div className="mt-5 grid gap-5 border-t border-white/10 pt-5 sm:grid-cols-2">
        <div>
          <h3 className="mb-3 text-sm font-bold">Angles</h3>
          <TagTable rows={angles} empty="No angle tags yet." />
        </div>
        <div>
          <h3 className="mb-3 text-sm font-bold">Formats</h3>
          <TagTable rows={formats} empty="No format tags yet." />
        </div>
      </div>
    </div>
  );
}

export default function InsightsSections() {
  const [data, setData] = useState<Bundle | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState("");
  const [notice, setNotice] = useState("");
  const [bioSlug, setBioSlug] = useState("");
  const [bioMode, setBioMode] = useState<"latest" | "rotate">("latest");
  const [compName, setCompName] = useState("");
  const [compUrl, setCompUrl] = useState("");
  const [webhook, setWebhook] = useState("");
  const [weekly, setWeekly] = useState(false);

  const refresh = useCallback(async () => {
    try {
      const res = await fetch("/api/insights", {
        signal: AbortSignal.timeout(15_000),
      });
      if (!res.ok) throw new Error("load");
      const bundle = (await res.json()) as Bundle;
      setData(bundle);
      setWebhook(bundle.settings.alertWebhookUrl);
      setWeekly(bundle.settings.weeklyReport);
      setError("");
    } catch {
      setError("Could not load analytics insights. Try refreshing.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const act = useCallback(
    async (action: string, payload: Record<string, unknown> = {}) => {
      setBusy(action);
      setNotice("");
      try {
        const res = await fetch("/api/insights", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action, ...payload }),
        });
        const body = await res.json().catch(() => ({}));
        if (!res.ok) {
          setNotice(
            typeof body?.error === "string" ? body.error : "That failed. Try again."
          );
          return null;
        }
        await refresh();
        return body;
      } catch {
        setNotice("Could not reach the server.");
        return null;
      } finally {
        setBusy("");
      }
    },
    [refresh]
  );

  const saveSettings = useCallback(async () => {
    setBusy("settings");
    setNotice("");
    try {
      const res = await fetch("/api/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ alertWebhookUrl: webhook.trim(), weeklyReport: weekly }),
      });
      const body = await res.json().catch(() => ({}));
      setNotice(
        res.ok
          ? "Alert settings saved."
          : typeof body?.error === "string"
            ? body.error
            : "Could not save settings."
      );
      if (res.ok) await refresh();
    } catch {
      setNotice("Could not reach the server.");
    } finally {
      setBusy("");
    }
  }, [webhook, weekly, refresh]);

  const derived = useMemo(() => {
    if (!data) return null;
    const { links, signups, activations } = data;
    const lag = lagSummary(signups);
    const trend = unknownTrend(signups, 30);
    const trendTotals = trend.reduce(
      (a, d) => ({ known: a.known + d.known, unknown: a.unknown + d.unknown }),
      { known: 0, unknown: 0 }
    );
    const mismatch = mismatchSummary(links, signups);
    const ranking = activationRanking(links, signups, activations);
    const totalSignups = signups.filter((s) => s.link_code).length;
    return {
      lag,
      trend,
      unknownShare:
        trendTotals.known + trendTotals.unknown > 0
          ? trendTotals.unknown / (trendTotals.known + trendTotals.unknown)
          : null,
      mismatch,
      ranking,
      angles: angleBreakdown(links, signups, activations),
      formats: formatBreakdown(links, signups, activations),
      activationRate:
        totalSignups > 0 ? Math.min(1, activations.length / totalSignups) : null,
    };
  }, [data]);

  if (loading) return null;
  if (error || !data || !derived) {
    return (
      <div className="rounded-2xl border border-red-500/40 bg-red-500/10 p-5 sm:p-6">
        <p className="text-sm text-red-300">{error || "Could not load analytics insights."}</p>
        <button type="button" onClick={refresh} className={`${BTN} mt-4`}>
          Try again
        </button>
      </div>
    );
  }

  const stats = [
    {
      label: "Median click → signup",
      value: formatLag(derived.lag.medianMs),
      sub: `${derived.lag.samples} timed signups`,
    },
    {
      label: "Unknown share · 30d",
      value:
        derived.unknownShare === null
          ? "—"
          : `${Math.round(derived.unknownShare * 100)}%`,
      sub: "signups with no post behind them",
    },
    {
      label: "Activation rate",
      value:
        derived.activationRate === null
          ? "—"
          : `${Math.round(derived.activationRate * 100)}%`,
      sub: `${data.activations.length} activated users`,
    },
    {
      label: "Self-report mismatch",
      value:
        derived.mismatch.mismatchRate === null
          ? "—"
          : `${Math.round(derived.mismatch.mismatchRate * 100)}%`,
      sub: `${derived.mismatch.reported} answers checked`,
    },
  ];
  const healthByCode = new Map(data.health.map((h) => [h.code, h]));
  const downCount = data.health.filter((h) => h.status === "down").length;
  const maxTrend = Math.max(1, ...derived.trend.map((d) => d.known + d.unknown));

  return (
    <>
      <AnimatePresence>
        {notice && (
          <motion.p
            key={notice}
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.25, ease: "easeOut" }}
            className="mb-4 rounded-xl border border-primary/40 bg-primary/10 px-4 py-3 text-xs leading-relaxed text-white/80"
          >
            {notice}
          </motion.p>
        )}
        {downCount > 0 && (
          <motion.p
            key="down"
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            className="mb-4 rounded-xl border border-red-500/40 bg-red-500/10 px-4 py-3 text-xs font-bold text-red-300"
          >
            {downCount} link destination{downCount === 1 ? " is" : "s are"} down
            at last check. Fix the site, then re-check below.
          </motion.p>
        )}
      </AnimatePresence>

      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {stats.map((stat, i) => (
          <motion.div
            key={stat.label}
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35, delay: i * 0.06, ease: [0.22, 1, 0.36, 1] }}
            className="rounded-2xl border border-white/10 bg-white/[0.03] p-4 backdrop-blur-sm"
          >
            <p className="font-mono text-[10px] font-bold tracking-widest text-white/40 uppercase">
              {stat.label}
            </p>
            <p className="mt-2 font-mono text-2xl font-bold tracking-tight text-primary">
              {stat.value}
            </p>
            <p className="mt-1 text-xs text-white/40">{stat.sub}</p>
          </motion.div>
        ))}
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <div className="lg:col-span-2">
          <Section
            title="Angles and formats that convert"
            sub="Green gradient rising from the centre is the hook angle. Deep green is the post format. Numbers on each point are angle signups / format signups."
            delay={0.1}
          >
            <AngleFormatRadar angles={derived.angles} formats={derived.formats} />
          </Section>
        </div>

        <Section
          title="Click → signup lag"
          sub="Time from first click on your post to the signup, stored by the snippet on the same device. Cross-device signups have no lag and are not guessed."
          delay={0.18}
        >
          {derived.lag.samples === 0 ? (
            <p className="text-sm text-white/50">
              No timed signups yet. New signups through your links will land here.
            </p>
          ) : (
            <ul className="space-y-3">
              {derived.lag.buckets.map((b) => (
                <li key={b.label} className="flex items-center gap-3">
                  <span className="w-28 shrink-0 text-sm text-white/70">{b.label}</span>
                  <Bar
                    value={b.count}
                    max={Math.max(1, ...derived.lag.buckets.map((x) => x.count))}
                  />
                  <span className="w-10 shrink-0 text-right font-mono text-xs font-bold">
                    {b.count}
                  </span>
                </li>
              ))}
            </ul>
          )}
          <p className="mt-3 text-xs text-white/40">
            Median {formatLag(derived.lag.medianMs)} · 90th percentile{" "}
            {formatLag(derived.lag.p90Ms)}
          </p>
        </Section>

        <Section
          title="Unknown trend · 30 days"
          sub="Green = traced to a post. Amber = signed up on your site with no code (cross-device, typed URL). Only shown when your site host is yours alone."
          delay={0.22}
        >
          <div className="flex h-28 items-end gap-1" aria-hidden="true">
            {derived.trend.map((d, i) => {
              const total = d.known + d.unknown;
              return (
                <motion.div
                  key={d.day}
                  initial={{ scaleY: 0 }}
                  animate={{ scaleY: 1 }}
                  transition={{ ...SPRING, delay: Math.min(i * 0.012, 0.3) }}
                  className="flex flex-1 origin-bottom flex-col justify-end gap-0.5"
                  style={{ height: `${Math.max(4, (total / maxTrend) * 100)}%` }}
                  title={`${d.day}: ${d.known} known, ${d.unknown} unknown`}
                >
                  {d.unknown > 0 && (
                    <div
                      className="w-full rounded-sm bg-amber-400/80"
                      style={{ height: `${(d.unknown / Math.max(1, total)) * 100}%` }}
                    />
                  )}
                  {d.known > 0 && (
                    <div
                      className="w-full rounded-sm bg-primary"
                      style={{ height: `${(d.known / Math.max(1, total)) * 100}%` }}
                    />
                  )}
                  {total === 0 && <div className="h-1 w-full rounded-sm bg-white/10" />}
                </motion.div>
              );
            })}
          </div>
          <p className="mt-3 text-xs text-white/40">
            Unknown share is the honest ceiling on attribution — shrinking it
            means more signups traced to a post.
          </p>
        </Section>

        <Section
          title="Ranked by activated users"
          sub="Call SignupSleuth.reportActivation() when a new user does the core action. Posts rank by people who stayed, not people who clicked."
          delay={0.26}
        >
          {derived.ranking.length === 0 ? (
            <p className="text-sm text-white/50">No links yet.</p>
          ) : (
            <ul className="space-y-3">
              {derived.ranking.slice(0, 8).map((r, i) => (
                <motion.li
                  key={r.code}
                  layout
                  transition={SPRING}
                  className="flex items-center gap-3"
                >
                  <span className="w-6 shrink-0 font-mono text-xs font-bold text-white/40">
                    {i + 1}
                  </span>
                  <span className="min-w-0 flex-1 truncate text-sm font-bold">
                    {r.name}
                    <span className="ml-2 font-mono text-[10px] font-bold text-white/40 uppercase">
                      {r.channel}
                    </span>
                  </span>
                  <span className="shrink-0 font-mono text-xs text-white/60">
                    <span className="font-bold text-primary">{r.activations}</span>{" "}
                    activated · {r.signups} signups
                    {r.activationRate !== null &&
                      ` · ${Math.round(r.activationRate * 100)}%`}
                  </span>
                </motion.li>
              ))}
            </ul>
          )}
        </Section>

        <Section
          title="“How did you hear?” vs reality"
          sub="Only counts answers your site passes with reportSignup({ selfReport }). The snippet never reads form values itself."
          delay={0.3}
        >
          {derived.mismatch.reported === 0 ? (
            <p className="text-sm text-white/50">
              No self-report answers yet. Pass the answer after signup and
              mismatches show up here.
            </p>
          ) : (
            <>
              <p className="text-sm text-white/70">
                <span className="font-mono font-bold text-primary">
                  {derived.mismatch.matched}
                </span>{" "}
                matched ·{" "}
                <span className="font-mono font-bold text-amber-300">
                  {derived.mismatch.mismatched}
                </span>{" "}
                said something else
              </p>
              <ul className="mt-3 space-y-2">
                {derived.mismatch.pairs.map((p) => (
                  <li key={`${p.said}-${p.actual}`} className="text-sm text-white/60">
                    Said <span className="font-bold text-white">{p.said}</span>,
                    actually <span className="font-bold text-primary">{p.actual}</span>{" "}
                    — {p.count}×
                  </li>
                ))}
              </ul>
            </>
          )}
        </Section>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <Section
          title="Bio link that swaps itself"
          sub="One stable URL for your bio. Latest = always your newest post. Rotate = cycles daily so one slot tests every post."
          delay={0.34}
        >
          <div className="flex flex-wrap gap-2">
            <div className="flex min-w-0 flex-1 items-center rounded-lg border border-white/10 bg-white/5 px-3">
              <span className="shrink-0 font-mono text-sm text-white/40">/bio/</span>
              <input
                value={bioSlug}
                onChange={(e) =>
                  setBioSlug(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ""))
                }
                placeholder="yourname"
                maxLength={32}
                className="w-full bg-transparent py-2.5 text-sm text-white placeholder:text-white/30 focus:outline-none"
              />
            </div>
            <div className="flex rounded-lg border border-white/10 bg-white/[0.03] p-1" role="group" aria-label="Bio mode">
              {(["latest", "rotate"] as const).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  aria-pressed={bioMode === mode}
                  onClick={() => setBioMode(mode)}
                  className={`rounded-md px-3 py-1.5 font-mono text-[11px] font-bold tracking-wide capitalize transition-colors duration-200 ${
                    bioMode === mode ? "bg-primary text-[#101010]" : "text-white/60 hover:text-white"
                  }`}
                >
                  {mode}
                </button>
              ))}
            </div>
            <motion.button
              type="button"
              whileTap={{ scale: 0.97 }}
              disabled={busy === "createBio" || bioSlug.length < 3}
              onClick={async () => {
                const ok = await act("createBio", { slug: bioSlug, mode: bioMode });
                if (ok) setBioSlug("");
              }}
              className={BTN}
            >
              Create
            </motion.button>
          </div>
          <ul className="mt-4 space-y-3">
            <AnimatePresence initial={false}>
              {data.bioLinks.map((bio) => {
                const target = pickBioLink(data.links, bio.mode);
                const url = `https://sign.upsleuth.workers.dev/bio/${bio.slug}`;
                return (
                  <motion.li
                    key={bio.id}
                    layout
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, scale: 0.98 }}
                    transition={SPRING}
                    className="rounded-xl border border-white/10 bg-black/30 p-3.5"
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="min-w-0 flex-1 break-all font-mono text-xs font-bold text-primary">
                        {url}
                      </span>
                      <CopyButton text={url} label="Copy" />
                      <button
                        type="button"
                        onClick={() => act("deleteBio", { id: bio.id })}
                        className="rounded-md border border-red-500/40 bg-red-500/10 px-2.5 py-1.5 font-mono text-[11px] font-bold text-red-300 transition-all duration-200 hover:bg-red-500/20 active:scale-[0.97]"
                      >
                        Delete
                      </button>
                    </div>
                    <p className="mt-1.5 text-xs text-white/40">
                      {bio.mode === "latest" ? "Always newest post" : "Rotates daily"} ·{" "}
                      {target
                        ? `points at “${target.name || target.code}” now`
                        : "no links yet to point at"}
                    </p>
                  </motion.li>
                );
              })}
            </AnimatePresence>
          </ul>
          {data.bioLinks.length === 0 && (
            <p className="mt-3 text-sm text-white/50">
              No bio link yet. Create one and never edit your bio per post again.
            </p>
          )}
        </Section>

        <Section
          title="Link health"
          sub="Probes each destination (bot-blocks count as unknown, never a false alarm). Alerts fire on a fresh down transition if a webhook is set."
          delay={0.38}
          action={
            <motion.button
              type="button"
              whileTap={{ scale: 0.97 }}
              disabled={busy === "checkHealth"}
              onClick={async () => {
                const body = await act("checkHealth");
                if (body) {
                  setNotice(
                    body.alertSent
                      ? "Health checked. Down alert sent to your webhook."
                      : "Health checked."
                  );
                }
              }}
              className={BTN}
            >
              {busy === "checkHealth" ? "Checking…" : "Check now"}
            </motion.button>
          }
        >
          {data.links.length === 0 ? (
            <p className="text-sm text-white/50">No links yet.</p>
          ) : (
            <ul className="space-y-2.5">
              {data.links.map((link) => {
                const h = healthByCode.get(link.code);
                const status = h?.status ?? "unchecked";
                return (
                  <li key={link.id} className="flex items-center gap-3">
                    <span
                      className={`relative flex h-2.5 w-2.5 shrink-0 ${
                        status === "up" ? "" : ""
                      }`}
                    >
                      {status === "up" && (
                        <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-primary opacity-50" />
                      )}
                      <span
                        className={`relative inline-flex h-2.5 w-2.5 rounded-full ${
                          status === "up"
                            ? "bg-primary"
                            : status === "down"
                              ? "bg-red-400"
                              : "bg-amber-400"
                        }`}
                      />
                    </span>
                    <span className="min-w-0 flex-1 truncate text-sm font-bold">
                      {link.name || link.code}
                    </span>
                    <span className="shrink-0 font-mono text-xs text-white/50">
                      {status}
                      {h?.http_status ? ` · ${h.http_status}` : ""}
                      {h && h.consecutive_failures > 1
                        ? ` · ${h.consecutive_failures} fails`
                        : ""}
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
        </Section>

        <Section
          title="Competitor watch"
          sub="Public homepage only: status, headline, signup page. Their traffic and signups are unknowable and never claimed."
          delay={0.46}
          action={
            <motion.button
              type="button"
              whileTap={{ scale: 0.97 }}
              disabled={busy === "checkCompetitors" || data.competitors.length === 0}
              onClick={() => act("checkCompetitors")}
              className={GHOST}
            >
              {busy === "checkCompetitors" ? "Checking…" : "Check all"}
            </motion.button>
          }
        >
          <div className="flex flex-wrap gap-2">
            <input
              value={compName}
              onChange={(e) => setCompName(e.target.value)}
              placeholder="Name"
              maxLength={60}
              className={`${INPUT} min-w-28 flex-1`}
            />
            <input
              value={compUrl}
              onChange={(e) => setCompUrl(e.target.value)}
              placeholder="competitor.com"
              className={`${INPUT} min-w-40 flex-[2]`}
            />
            <motion.button
              type="button"
              whileTap={{ scale: 0.97 }}
              disabled={busy === "addCompetitor" || !compName.trim() || !compUrl.trim()}
              onClick={async () => {
                const ok = await act("addCompetitor", {
                  name: compName.trim(),
                  url: compUrl.trim(),
                });
                if (ok) {
                  setCompName("");
                  setCompUrl("");
                }
              }}
              className={BTN}
            >
              Watch
            </motion.button>
          </div>
          <ul className="mt-4 space-y-3">
            <AnimatePresence initial={false}>
              {data.competitors.map((competitor) => {
                const snaps = data.snapshots.filter(
                  (s) => s.competitor_id === competitor.id
                );
                const latest = snaps[0];
                const prev = snaps[1];
                const changes = latest
                  ? competitorChanges(
                      prev
                        ? {
                            status: prev.status as "up" | "down" | "unknown",
                            httpStatus: prev.http_status,
                            title: prev.title,
                            signupUrl: prev.signup_url,
                            checkedAt: prev.checked_at,
                          }
                        : null,
                      {
                        status: latest.status as "up" | "down" | "unknown",
                        httpStatus: latest.http_status,
                        title: latest.title,
                        signupUrl: latest.signup_url,
                        checkedAt: latest.checked_at,
                      }
                    )
                  : ["Not checked yet."];
                return (
                  <motion.li
                    key={competitor.id}
                    layout
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, scale: 0.98 }}
                    transition={SPRING}
                    className="rounded-xl border border-white/10 bg-black/30 p-3.5"
                  >
                    <div className="flex items-center gap-2">
                      <span
                        className={`h-2.5 w-2.5 shrink-0 rounded-full ${
                          latest?.status === "up"
                            ? "bg-primary"
                            : latest?.status === "down"
                              ? "bg-red-400"
                              : "bg-amber-400"
                        }`}
                      />
                      <span className="min-w-0 flex-1 truncate text-sm font-bold">
                        {competitor.name}
                        <span className="ml-2 font-mono text-xs font-normal text-white/40">
                          {competitor.url.replace(/^https?:\/\//, "")}
                        </span>
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          act("deleteCompetitor", { id: competitor.id })
                        }
                        className="rounded-md border border-red-500/40 bg-red-500/10 px-2.5 py-1.5 font-mono text-[11px] font-bold text-red-300 transition-all duration-200 hover:bg-red-500/20 active:scale-[0.97]"
                      >
                        Remove
                      </button>
                    </div>
                    {latest?.title && (
                      <p className="mt-1.5 truncate text-xs text-white/50">
                        “{latest.title}”
                      </p>
                    )}
                    <ul className="mt-1.5 space-y-0.5">
                      {changes.map((change) => (
                        <li key={change} className="text-xs text-white/60">
                          {change}
                        </li>
                      ))}
                    </ul>
                  </motion.li>
                );
              })}
            </AnimatePresence>
          </ul>
          {data.competitors.length === 0 && (
            <p className="mt-3 text-sm text-white/50">
              No competitors watched yet. Add one and get a first snapshot instantly.
            </p>
          )}
        </Section>
      </div>
    </>
  );
}

/** Weekly report as a crumpled coffee-coloured paper ball that
 *  unfolds itself step by step, then plain-language lines roll up. */
export function WeeklyReportPaper() {
  const [data, setData] = useState<Bundle | null>(null);
  const [busy, setBusy] = useState("");
  const [notice, setNotice] = useState("");
  const [webhook, setWebhook] = useState("");
  const [weekly, setWeekly] = useState(false);
  const refresh = useCallback(async () => {
    try {
      const res = await fetch("/api/insights", { signal: AbortSignal.timeout(15_000) });
      if (!res.ok) return;
      const bundle = (await res.json()) as Bundle;
      setData(bundle);
      setWebhook(bundle.settings.alertWebhookUrl);
      setWeekly(bundle.settings.weeklyReport);
    } catch { /* paper shows its empty state */ }
  }, []);
  useEffect(() => { refresh(); }, [refresh]);

  const lines = useMemo(() => {
    if (!data) return ["Your weekly report is unfolding…"];
    const weekAgo = Date.now() - 7 * 86400000;
    const recent = data.signups.filter((s) => new Date(s.created_at).getTime() >= weekAgo);
    const unknown = recent.filter((s) => !s.link_code).length;
    const counts = new Map<string, number>();
    for (const s of recent) if (s.link_code) counts.set(s.link_code, (counts.get(s.link_code) ?? 0) + 1);
    let top: LinkRecord | null = null; let topCount = 0;
    for (const l of data.links) { const c = counts.get(l.code) ?? 0; if (c > topCount) { top = l; topCount = c; } }
    const dead = data.links.filter((l) => (counts.get(l.code) ?? 0) === 0).length;
    return [
      `You got ${data.report.signups} signup${data.report.signups === 1 ? "" : "s"} this week.`,
      top ? `Your best post was “${top.name || top.code}” — it brought ${topCount}.` : "No post brought a signup yet this week. Share a link and watch this page.",
      unknown > 0 ? `${unknown} signup${unknown === 1 ? "" : "s"} arrived with no post behind ${unknown === 1 ? "it" : "them"}, so we honestly call ${unknown === 1 ? "it" : "them"} unknown.` : "Every signup this week was traced to its post. Nothing hidden.",
      `${data.activations.length} ${data.activations.length === 1 ? "person" : "people"} actually activated, not just signed up.`,
      dead > 0 ? `${dead} link${dead === 1 ? "" : "s"} brought nothing this week. Post differently, or let ${dead === 1 ? "it" : "them"} rest.` : "Every link pulled its weight this week.",
    ];
  }, [data]);

  const sendWebhook = async () => {
    setBusy("webhook"); setNotice("");
    try {
      const res = await fetch("/api/insights", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "sendReportWebhook" }) });
      const body = await res.json().catch(() => ({}));
      setNotice(res.ok && body.sent ? "Report sent to your webhook." : "Webhook did not accept the report. Check the URL below.");
    } catch { setNotice("Could not reach the server."); } finally { setBusy(""); }
  };
  const saveSettings = async () => {
    setBusy("settings"); setNotice("");
    try {
      const res = await fetch("/api/settings", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ alertWebhookUrl: webhook.trim(), weeklyReport: weekly }) });
      const body = await res.json().catch(() => ({}));
      setNotice(res.ok ? "Alert settings saved." : typeof body?.error === "string" ? body.error : "Could not save settings.");
      if (res.ok) await refresh();
    } catch { setNotice("Could not reach the server."); } finally { setBusy(""); }
  };

  return (
    <section aria-label="Weekly report" className={CARD}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold tracking-tight">Your week, in plain words</h2>
          <p className="mt-0.5 text-xs text-white/50">The weekly report, unfolded for you.</p>
        </div>
        <span className="font-mono text-[10px] font-bold tracking-widest text-primary uppercase">Weekly report</span>
      </div>

      <div className="mt-4" style={{ perspective: 900 }}>
        <motion.div
          initial={{ scale: 0.16, rotate: -22, rotateX: 58, borderRadius: "48% 52% 55% 45% / 52% 46% 54% 48%", filter: "brightness(0.72) contrast(1.15)" }}
          animate={{
            scale: [0.16, 0.34, 0.62, 0.88, 1],
            rotate: [-22, 14, -7, 2, 0],
            rotateX: [58, 38, 18, 5, 0],
            borderRadius: ["48% 52% 55% 45% / 52% 46% 54% 48%", "38% 44% 42% 40% / 40% 42% 44% 40%", "24px 30px 22px 34px / 28px 22px 32px 24px", "12px 16px 12px 18px / 14px 12px 16px 12px", "6px"],
            filter: ["brightness(0.72) contrast(1.15)", "brightness(0.84) contrast(1.1)", "brightness(0.94) contrast(1.05)", "brightness(1) contrast(1.02)", "brightness(1) contrast(1)"],
          }}
          transition={{ duration: 1.7, times: [0, 0.28, 0.55, 0.8, 1], ease: [0.22, 1, 0.36, 1] }}
          className="relative overflow-hidden px-5 py-5 text-[#3b2a18] shadow-[0_24px_50px_rgba(0,0,0,0.45)] will-change-transform sm:px-7 sm:py-6"
          style={{
            transformOrigin: "50% 42%",
            background:
              "radial-gradient(90% 70% at 18% 8%, rgba(146,104,52,0.28), transparent 55%), radial-gradient(70% 60% at 88% 92%, rgba(120,72,28,0.24), transparent 60%), repeating-linear-gradient(97deg, rgba(120,84,40,0.07) 0 2px, transparent 2px 9px), repeating-linear-gradient(4deg, rgba(120,84,40,0.05) 0 1px, transparent 1px 7px), linear-gradient(150deg, #f3e2c2 0%, #e8d0a8 48%, #dcc096 100%)",
          }}
        >
          {/* creases that fade as it flattens */}
          <motion.div aria-hidden="true" initial={{ opacity: 0.75 }} animate={{ opacity: 0.22 }} transition={{ duration: 1.7, ease: "easeOut" }}
            className="pointer-events-none absolute inset-0"
            style={{ background: "linear-gradient(115deg, transparent 42%, rgba(90,58,24,0.35) 49%, rgba(255,248,230,0.5) 52%, transparent 60%), linear-gradient(24deg, transparent 58%, rgba(90,58,24,0.28) 66%, rgba(255,248,230,0.42) 69%, transparent 76%)" }} />
          <div className="relative">
            <RevealLine delay={1.15} className="font-mono text-[10px] font-bold tracking-[0.24em] text-[#7a5526] uppercase">
              SignupSleuth · Weekly report
            </RevealLine>
            <div className="mt-3 flex items-baseline gap-3">
              <span className="font-mono text-6xl font-bold tracking-tighter text-[#2e2010]">
                <RollingNumber value={data?.report.signups ?? 0} />
              </span>
              <span className="text-sm font-bold text-[#6b4a22]">signups this week</span>
            </div>
            <div className="mt-4 space-y-2.5 border-t border-[#8a6535]/35 pt-4">
              {lines.map((line, i) => (
                <RevealLine key={line} delay={1.3 + i * 0.14} className="text-[15px] leading-relaxed font-medium">
                  {line}
                </RevealLine>
              ))}
            </div>
            <RevealLine delay={2.05} className="mt-5 font-mono text-[10px] font-bold tracking-widest text-[#7a5526] uppercase">
              Rank posts by signups, not likes.
            </RevealLine>
          </div>
        </motion.div>
      </div>

      {notice && <p className="mt-3 rounded-xl border border-primary/40 bg-primary/10 px-4 py-3 text-xs text-white/80">{notice}</p>}
      <div className="mt-4 flex flex-wrap gap-2">
        {data && <CopyButton text={data.report.markdown} label="Copy report" />}
        <motion.button type="button" whileTap={{ scale: 0.97 }} disabled={busy === "webhook" || !data} onClick={sendWebhook} className={GHOST}>
          Send to webhook
        </motion.button>
      </div>
      <p className="mt-3 text-xs leading-relaxed text-white/40">
        {data?.emailConfigured
          ? "Email is configured; the scheduled sweep sends this when the weekly report is on."
          : "Email needs a Resend key on the server — until then, copy it or send it to your webhook. Nothing pretends an email went out."}
      </p>
      <div className="mt-4 space-y-3 border-t border-white/10 pt-4">
        <label className="block">
          <span className="font-mono text-[10px] font-bold tracking-widest text-white/40 uppercase">Alert webhook URL (https)</span>
          <input value={webhook} onChange={(e) => setWebhook(e.target.value)} placeholder="https://hooks.example.com/…" className={`${INPUT} mt-1.5`} />
        </label>
        <label className="flex cursor-pointer items-center justify-between gap-3">
          <span className="text-sm text-white/70">Weekly report in the scheduled sweep</span>
          <button type="button" role="switch" aria-checked={weekly} onClick={() => setWeekly(!weekly)}
            className={`relative h-7 w-12 shrink-0 rounded-full transition-colors duration-200 ${weekly ? "bg-primary" : "bg-white/15"}`}>
            <motion.span layout transition={SPRING} className={`absolute top-1 h-5 w-5 rounded-full bg-[#101010] ${weekly ? "right-1" : "left-1 bg-white/70"}`} />
          </button>
        </label>
        <motion.button type="button" whileTap={{ scale: 0.97 }} disabled={busy === "settings"} onClick={saveSettings} className={BTN}>
          Save alert settings
        </motion.button>
      </div>
    </section>
  );
}
