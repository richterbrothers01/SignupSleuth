"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { LinkRecord, SignupRecord } from "@/lib/types";

type Period = "7" | "30" | "all";

const LIME = "#a3ff12";
const GREY = "#a1a1aa";
const AMBER = "#fbbf24";
const TICK_FILL = "#a1a1aa";
const GRID_STROKE = "rgba(128,128,128,0.2)";
const TOOLTIP_STYLE = {
  background: "#171717",
  border: "1px solid rgba(255,255,255,0.1)",
  borderRadius: "12px",
  fontSize: "12px",
  color: "#fff",
} as const;

const PERIODS: { value: Period; label: string }[] = [
  { value: "7", label: "7 days" },
  { value: "30", label: "30 days" },
  { value: "all", label: "All" },
];

function dayKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function parseDayKey(key: string): Date {
  const [y, m, d] = key.split("-").map(Number);
  return new Date(y, m - 1, d);
}

function shortLabel(key: string): string {
  return parseDayKey(key).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
  });
}

function startOfDay(date: Date): Date {
  const d = new Date(date);
  d.setHours(0, 0, 0, 0);
  return d;
}

/** Daily buckets from `from` to `to` inclusive, zero-filled. */
function dailyBuckets(from: Date, to: Date) {
  const buckets: { key: string; label: string; signups: number }[] = [];
  const cursor = startOfDay(from);
  const end = startOfDay(to);
  while (cursor <= end) {
    const key = dayKey(cursor);
    buckets.push({ key, label: shortLabel(key), signups: 0 });
    cursor.setDate(cursor.getDate() + 1);
  }
  return buckets;
}

/**
 * Loading placeholder mirroring the loaded layout (filters, totals,
 * via-link card, both 260px chart cards) so nothing shifts when data
 * arrives. Bar heights match the text line heights they stand in for.
 */
function AnalyticsSkeleton() {
  const bar = "animate-pulse rounded-md bg-white/10";
  const card =
    "rounded-2xl border border-white/10 bg-white/[0.03] p-5 sm:p-6";
  return (
    <div aria-busy="true">
      <span className="sr-only" role="status">
        Loading analytics…
      </span>
      {/* Filters */}
      <div aria-hidden="true" className="mb-4 flex flex-wrap items-center gap-3">
        <div className={`${bar} h-[38px] w-44`} />
        <div className={`${bar} h-[38px] w-56`} />
      </div>
      {/* Totals row */}
      <div aria-hidden="true" className="mb-4 grid grid-cols-3 gap-3">
        {["Signups", "Clicks", "Conversion"].map((label) => (
          <div key={label} className={card}>
            <div className={`${bar} h-4 w-16 max-w-full`} />
            <div className={`${bar} mt-2 h-7 w-14 max-w-full sm:h-8`} />
          </div>
        ))}
      </div>
      {/* Via link vs via field */}
      <div aria-hidden="true" className={`mb-4 ${card}`}>
        <div className={`${bar} h-4 w-40 max-w-full`} />
        <div className={`${bar} mt-3 h-5 w-64 max-w-full`} />
      </div>
      {/* Chart cards */}
      {[0, 1].map((i) => (
        <div
          key={i}
          aria-hidden="true"
          className={i === 0 ? `mb-4 ${card}` : card}
        >
          <div className={`${bar} h-7 w-48 max-w-full`} />
          <div className={`${bar} mt-0.5 h-4 w-32 max-w-full`} />
          {i === 1 && <div className={`${bar} mt-4 h-4 w-40 max-w-full`} />}
          <div className={`${bar} mt-4 h-[260px] w-full`} />
        </div>
      ))}
    </div>
  );
}

export default function AnalyticsPage() {
  const [links, setLinks] = useState<LinkRecord[]>([]);
  const [signups, setSignups] = useState<SignupRecord[]>([]);
  const [demo, setDemo] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [selectedCode, setSelectedCode] = useState<string>("all");
  const [period, setPeriod] = useState<Period>("30");

  // "now" is read only after mount (useEffect), never during render:
  // Next.js prerendering errors on `new Date()` in a Client Component.
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => {
    setNow(new Date());
  }, []);

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      const [linksRes, signupsRes] = await Promise.all([
        fetch("/api/links", { signal: AbortSignal.timeout(10_000) }),
        fetch("/api/signups?limit=1000", { signal: AbortSignal.timeout(10_000) }),
      ]);
      if (!linksRes.ok || !signupsRes.ok) {
        setLoadError("Could not load your analytics data. Try refreshing.");
        return;
      }
      const linksData = await linksRes.json();
      const signupsData = await signupsRes.json();
      setLinks(Array.isArray(linksData.links) ? linksData.links : []);
      setSignups(Array.isArray(signupsData.signups) ? signupsData.signups : []);
      setDemo(Boolean(linksData.demo || signupsData.demo));
      setLoadError("");
    } catch {
      setLoadError("Could not load your analytics data. Try refreshing.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const selectedLink = useMemo(
    () => links.find((l) => l.code === selectedCode) ?? null,
    [links, selectedCode]
  );

  /** Signups in scope: selected link (if any) + period. Before mount
   *  `now` is null, so the period filter is skipped (no data yet anyway). */
  const scopedSignups = useMemo(() => {
    let from: Date | null = null;
    if (now && (period === "7" || period === "30")) {
      from = startOfDay(now);
      from.setDate(from.getDate() - (Number(period) - 1));
    }
    return signups.filter((s) => {
      if (selectedCode !== "all" && s.link_code !== selectedCode) return false;
      if (from) {
        const created = new Date(s.created_at);
        if (Number.isNaN(created.getTime()) || created < from) return false;
      }
      return true;
    });
  }, [signups, selectedCode, period, now]);

  /** Clicks are stored as an all-time total per link (no per-day data), so the
   *  period filter cannot apply to them. */
  const scopedClicks = useMemo(() => {
    if (selectedCode === "all") {
      return links.reduce((sum, l) => sum + l.clicks, 0);
    }
    return selectedLink?.clicks ?? 0;
  }, [links, selectedCode, selectedLink]);

  const viaLink = useMemo(
    () => scopedSignups.filter((s) => s.source === "link").length,
    [scopedSignups]
  );
  const viaField = useMemo(
    () => scopedSignups.filter((s) => s.source === "field").length,
    [scopedSignups]
  );

  const conversion =
    scopedClicks > 0
      ? `${((scopedSignups.length / scopedClicks) * 100).toFixed(1)}%`
      : "—";

  const hasActivity = scopedSignups.length > 0 || scopedClicks > 0;

  /** Signups-over-time buckets for the selected scope + period. */
  const timeSeries = useMemo(() => {
    if (period === "7" || period === "30") {
      // Before mount there is no "now" yet; buckets render after mount.
      if (now === null) return [];
      const days = Number(period);
      const to = now;
      const from = startOfDay(to);
      from.setDate(from.getDate() - (days - 1));
      const buckets = dailyBuckets(from, to);
      const byKey = new Map(buckets.map((b) => [b.key, b]));
      for (const s of scopedSignups) {
        const created = new Date(s.created_at);
        if (Number.isNaN(created.getTime())) continue;
        const bucket = byKey.get(dayKey(created));
        if (bucket) bucket.signups += 1;
      }
      return buckets;
    }

    // "All": full date range of the scoped signups, at most 30 buckets.
    if (scopedSignups.length === 0) return [];
    let min = Infinity;
    let max = -Infinity;
    for (const s of scopedSignups) {
      const t = new Date(s.created_at).getTime();
      if (Number.isNaN(t)) continue;
      if (t < min) min = t;
      if (t > max) max = t;
    }
    if (!Number.isFinite(min) || !Number.isFinite(max)) return [];
    const from = startOfDay(new Date(min));
    const to = startOfDay(new Date(max));
    const spanDays = Math.round((to.getTime() - from.getTime()) / 86400000) + 1;
    if (spanDays <= 30) {
      const buckets = dailyBuckets(from, to);
      const byKey = new Map(buckets.map((b) => [b.key, b]));
      for (const s of scopedSignups) {
        const created = new Date(s.created_at);
        if (Number.isNaN(created.getTime())) continue;
        const bucket = byKey.get(dayKey(created));
        if (bucket) bucket.signups += 1;
      }
      return buckets;
    }
    // Longer range: group into 7-day buckets so there are at most 30.
    const buckets: { key: string; label: string; signups: number }[] = [];
    const cursor = new Date(from);
    while (cursor <= to) {
      const key = dayKey(cursor);
      buckets.push({ key, label: shortLabel(key), signups: 0 });
      cursor.setDate(cursor.getDate() + 7);
    }
    for (const s of scopedSignups) {
      const created = new Date(s.created_at);
      if (Number.isNaN(created.getTime())) continue;
      const idx = Math.floor(
        (startOfDay(created).getTime() - from.getTime()) / (7 * 86400000)
      );
      if (buckets[idx]) buckets[idx].signups += 1;
    }
    return buckets;
  }, [scopedSignups, period, now]);

  /** Clicks vs signups bars. All links: one grouped pair per link. Single
   *  link: per-day signup bars (clicks are an all-time total per link, not
   *  tracked per day, so no daily click bars exist to show). */
  const barData = useMemo(() => {
    if (selectedCode === "all") {
      return links.map((l) => ({
        key: l.code,
        label: l.name || l.code,
        clicks: l.clicks,
        signups: signups.filter((s) => s.link_code === l.code).length,
      }));
    }
    return timeSeries.map((b) => ({
      key: b.key,
      label: b.label,
      signups: b.signups,
    }));
  }, [links, signups, selectedCode, timeSeries]);

  const totals = [
    { label: "Signups", value: String(scopedSignups.length) },
    { label: "Clicks", value: String(scopedClicks) },
    { label: "Conversion", value: conversion },
  ];

  return (
    <>
      <div className="mb-6">
        <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
          Analytics
        </h1>
        <p className="mt-1 text-sm text-white/50">
          Which post brought each signup, over time.
        </p>
      </div>

      {demo && !loading && (
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.25, ease: "easeOut" }}
          className="mb-4 rounded-xl border border-amber-400/30 bg-amber-400/10 px-4 py-3 text-xs leading-relaxed text-amber-200"
        >
          Demo data: Neon is not connected yet, so links and signups
          shown here are sample data and reset when the server restarts.
        </motion.div>
      )}

      {loading ? (
        <AnalyticsSkeleton />
      ) : loadError ? (
        <div className="rounded-2xl border border-red-500/40 bg-red-500/10 p-5 sm:p-6">
          <p className="text-sm text-red-300">{loadError}</p>
          <button
            type="button"
            onClick={refresh}
            className="mt-4 rounded-lg bg-primary px-4 py-2 font-mono text-[11px] font-bold tracking-widest text-[#101010] uppercase transition-colors duration-200 hover:bg-primary/90 active:scale-[0.97]"
          >
            Try again
          </button>
        </div>
      ) : links.length === 0 ? (
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.25, ease: "easeOut" }}
          className="rounded-2xl border border-white/10 bg-white/[0.03] p-5 text-center sm:p-6"
        >
          <p className="text-sm text-white/70">
            No links yet. Create your first link and its analytics will show
            up here.
          </p>
          <Link
            href="/dashboard"
            className="mt-4 inline-block rounded-lg bg-primary px-4 py-2 font-mono text-[11px] font-bold tracking-widest text-[#101010] uppercase transition-colors duration-200 hover:bg-primary/90 active:scale-[0.97]"
          >
            Create your first link
          </Link>
        </motion.div>
      ) : (
        <>
          {/* Filters */}
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.25, ease: "easeOut" }}
            className="mb-4 flex flex-wrap items-center gap-3"
          >
            <label className="sr-only" htmlFor="analytics-link-select">
              Link
            </label>
            <select
              id="analytics-link-select"
              value={selectedCode}
              onChange={(e) => setSelectedCode(e.target.value)}
              className="rounded-lg border border-white/10 bg-[#171717] px-3 py-2 text-sm text-white outline-none focus:border-primary/60"
            >
              <option value="all">All links</option>
              {links.map((l) => (
                <option key={l.id} value={l.code}>
                  {l.name || l.code} — {l.channel} ({l.code})
                </option>
              ))}
            </select>

            <div
              className="flex rounded-lg border border-white/10 bg-white/[0.03] p-1"
              role="group"
              aria-label="Period"
            >
              {PERIODS.map((p) => (
                <button
                  key={p.value}
                  type="button"
                  onClick={() => setPeriod(p.value)}
                  aria-pressed={period === p.value}
                  className={`rounded-md px-3 py-1.5 font-mono text-[11px] font-bold tracking-wide transition-colors duration-200 ${
                    period === p.value
                      ? "bg-primary text-[#101010]"
                      : "text-white/60 hover:text-white"
                  }`}
                >
                  {p.label}
                </button>
              ))}
            </div>
          </motion.div>

          {/* Totals row */}
          <div className="mb-4 grid grid-cols-3 gap-3">
            {totals.map((stat, i) => (
              <motion.div
                key={stat.label}
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{
                  duration: 0.25,
                  delay: Math.min(0.05 + i * 0.05, 0.2),
                  ease: "easeOut",
                }}
                className="rounded-2xl border border-white/10 bg-white/[0.03] p-5 sm:p-6"
              >
                <p className="font-mono text-[10px] font-bold tracking-widest text-white/40 uppercase">
                  {stat.label}
                </p>
                <p className="mt-2 truncate font-mono text-xl font-bold tracking-tight sm:text-2xl">
                  {stat.value}
                </p>
              </motion.div>
            ))}
          </div>

          {/* Via link vs via field */}
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.25, delay: 0.15, ease: "easeOut" }}
            className="mb-4 rounded-2xl border border-white/10 bg-white/[0.03] p-5 sm:p-6"
          >
            <p className="font-mono text-[10px] font-bold tracking-widest text-white/40 uppercase">
              How signups arrived
            </p>
            <div className="mt-3 flex flex-wrap gap-6">
              <p className="text-sm text-white/70">
                <span className="mr-2 inline-block h-2.5 w-2.5 rounded-full bg-[#a3ff12]" />
                Via link{" "}
                <span className="font-mono font-bold text-white">
                  {viaLink}
                </span>
              </p>
              <p className="text-sm text-white/70">
                <span className="mr-2 inline-block h-2.5 w-2.5 rounded-full bg-[#fbbf24]" />
                Via field{" "}
                <span className="font-mono font-bold text-white">
                  {viaField}
                </span>
              </p>
            </div>
            {(period === "7" || period === "30") && (
              <p className="mt-3 text-xs text-white/40">
                Clicks are all-time totals per link (clicks aren&apos;t dated),
                while signups follow the selected period.
              </p>
            )}
          </motion.div>

          {!hasActivity ? (
            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.25, delay: 0.2, ease: "easeOut" }}
              className="rounded-2xl border border-white/10 bg-white/[0.03] p-5 text-center sm:p-6"
            >
              <p className="text-sm text-white/70">
                No activity yet for this link. Share it and the numbers will
                show up here.
              </p>
            </motion.div>
          ) : (
            <>
              {/* Signups over time */}
              <motion.div
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.25, delay: 0.2, ease: "easeOut" }}
                className="mb-4 rounded-2xl border border-white/10 bg-white/[0.03] p-5 sm:p-6"
              >
                <h2 className="text-lg font-bold tracking-tight">
                  Signups over time
                </h2>
                <p className="mt-0.5 font-mono text-[10px] font-bold tracking-widest text-white/40 uppercase">
                  {selectedCode === "all"
                    ? "All links"
                    : (selectedLink?.name || selectedCode)}{" "}
                  · {PERIODS.find((p) => p.value === period)?.label}
                </p>
                <div className="mt-4 h-[260px] w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart
                      data={timeSeries}
                      margin={{ top: 8, right: 8, bottom: 0, left: -8 }}
                    >
                      <defs>
                        <linearGradient
                          id="signupFill"
                          x1="0"
                          y1="0"
                          x2="0"
                          y2="1"
                        >
                          <stop
                            offset="0%"
                            stopColor={LIME}
                            stopOpacity={0.35}
                          />
                          <stop
                            offset="100%"
                            stopColor={LIME}
                            stopOpacity={0}
                          />
                        </linearGradient>
                      </defs>
                      <CartesianGrid
                        stroke={GRID_STROKE}
                        vertical={false}
                      />
                      <XAxis
                        dataKey="label"
                        tick={{ fill: TICK_FILL, fontSize: 11 }}
                        axisLine={false}
                        tickLine={false}
                      />
                      <YAxis
                        allowDecimals={false}
                        tick={{ fill: TICK_FILL, fontSize: 11 }}
                        axisLine={false}
                        tickLine={false}
                        width={32}
                      />
                      <Tooltip
                        contentStyle={TOOLTIP_STYLE}
                        labelStyle={{ color: "#fff" }}
                      />
                      <Area
                        type="monotone"
                        dataKey="signups"
                        name="Signups"
                        stroke={LIME}
                        strokeWidth={2}
                        fill="url(#signupFill)"
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              </motion.div>

              {/* Clicks vs signups */}
              <motion.div
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.25, delay: 0.2, ease: "easeOut" }}
                className="rounded-2xl border border-white/10 bg-white/[0.03] p-5 sm:p-6"
              >
                <h2 className="text-lg font-bold tracking-tight">
                  Clicks vs signups
                </h2>
                <p className="mt-0.5 font-mono text-[10px] font-bold tracking-widest text-white/40 uppercase">
                  {selectedCode === "all"
                    ? "Per link"
                    : "Per day · signups only"}
                </p>
                <div className="mt-4 flex flex-wrap gap-4 text-xs text-white/60">
                  <span>
                    <span className="mr-1.5 inline-block h-2.5 w-2.5 rounded-sm bg-[#a1a1aa]" />
                    Clicks
                  </span>
                  <span>
                    <span className="mr-1.5 inline-block h-2.5 w-2.5 rounded-sm bg-[#a3ff12]" />
                    Signups
                  </span>
                </div>
                <div className="mt-2 h-[260px] w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={barData}
                      margin={{ top: 8, right: 8, bottom: 0, left: -8 }}
                    >
                      <CartesianGrid
                        stroke={GRID_STROKE}
                        vertical={false}
                      />
                      <XAxis
                        dataKey="label"
                        tick={{ fill: TICK_FILL, fontSize: 11 }}
                        axisLine={false}
                        tickLine={false}
                        interval="preserveStartEnd"
                      />
                      <YAxis
                        allowDecimals={false}
                        tick={{ fill: TICK_FILL, fontSize: 11 }}
                        axisLine={false}
                        tickLine={false}
                        width={32}
                      />
                      <Tooltip
                        contentStyle={TOOLTIP_STYLE}
                        labelStyle={{ color: "#fff" }}
                        cursor={{ fill: "rgba(128,128,128,0.08)" }}
                      />
                      {selectedCode === "all" && (
                        <Bar
                          dataKey="clicks"
                          name="Clicks"
                          fill={GREY}
                          radius={[4, 4, 0, 0]}
                        />
                      )}
                      <Bar
                        dataKey="signups"
                        name="Signups"
                        fill={LIME}
                        radius={[4, 4, 0, 0]}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
                {selectedCode !== "all" && (
                  <p className="mt-3 text-xs text-white/40">
                    Clicks are counted as an all-time total per link, not per
                    day, so daily click bars aren&apos;t available — total
                    clicks for this link: {scopedClicks}.
                  </p>
                )}
              </motion.div>
            </>
          )}
        </>
      )}
    </>
  );
}
