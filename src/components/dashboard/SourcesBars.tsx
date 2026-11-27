"use client";

import { useEffect, useMemo, useState } from "react";
import { motion } from "framer-motion";
import { cn } from "@/lib/utils";
import type { LinkRecord, SignupRecord } from "@/lib/types";
import { timeAgo } from "@/lib/format";
import { channelBadgeClass } from "./LinksTable";

/**
 * Signups by source, adapted from the Vengeance agent bento grid
 * Card4 pattern: horizontal bars animate width from 0 to their fill
 * percent, the active row gets a highlighted icon chip, and a signup
 * log ticker on the right cycles every 2000ms.
 */

interface SourceRow {
  key: string;
  name: string;
  channel: LinkRecord["channel"] | "Other";
  signups: number;
  fill: number;
}

interface LogEntry {
  key: string;
  post: string;
  channel: LinkRecord["channel"] | "Other";
  text: string;
  time: string;
}

export default function SourcesBars({
  links,
  signups,
}: {
  links: LinkRecord[];
  signups: SignupRecord[];
}) {
  const rows = useMemo<SourceRow[]>(() => {
    const byCode = new Map(links.map((l) => [l.code, l]));
    const counts = new Map<string, number>();
    let unknown = 0;
    for (const s of signups) {
      if (!s.link_code) {
        unknown += 1;
        continue;
      }
      counts.set(s.link_code, (counts.get(s.link_code) ?? 0) + 1);
    }
    const list: SourceRow[] = links.map((l) => ({
      key: l.code,
      name: l.name || l.code,
      channel: l.channel,
      signups: counts.get(l.code) ?? 0,
      fill: 0,
    }));
    if (unknown > 0) {
      list.push({
        key: "unknown",
        name: "Unknown",
        channel: "Other",
        signups: unknown,
        fill: 0,
      });
    }
    const max = Math.max(1, ...list.map((r) => r.signups));
    for (const r of list) r.fill = Math.round((r.signups / max) * 100);
    return list.sort((a, b) => b.signups - a.signups);
  }, [links, signups]);

  // "now" for timeAgo labels: read after mount, never during render.
  const [nowMs, setNowMs] = useState<number | null>(null);

  const log = useMemo<LogEntry[]>(() => {
    const byCode = new Map(links.map((l) => [l.code, l]));
    return signups.slice(0, 6).map((s) => {
      const link = s.link_code ? byCode.get(s.link_code) : undefined;
      const post = link?.name || (s.link_code ?? "Unknown");
      return {
        key: s.id,
        post,
        channel: link?.channel ?? "Other",
        text: !s.link_code
          ? `${post}: signup, no source`
          : s.source === "field"
            ? `${post}: field says ${post}`
            : `${post}: new signup`,
        time: timeAgo(s.created_at, nowMs ?? undefined),
      };
    });
  }, [links, signups, nowMs]);

  const [tick, setTick] = useState(0);

  useEffect(() => {
    setNowMs(Date.now());
    if (log.length === 0) return;
    const interval = setInterval(() => {
      setNowMs(Date.now());
      setTick((prev) => (prev + 1) % log.length);
    }, 2000);
    return () => clearInterval(interval);
  }, [log.length]);

  const activePost =
    log.length > 0
      ? log[tick].post
      : null;
  const recentLog = [0, 1, 2, 3].map(
    (offset) => log[(tick - offset + log.length) % log.length]
  );

  if (rows.length === 0) {
    return (
      <p className="rounded-lg border border-dashed border-white/10 px-4 py-6 text-center text-sm text-white/50">
        No sources yet. Create a link and share it to see where signups
        come from.
      </p>
    );
  }

  return (
    <div className="flex w-full flex-col gap-5 sm:flex-row">
      <div className="flex min-w-0 flex-1 flex-col gap-3">
        <p className="font-mono text-[10px] font-bold tracking-widest text-white/40 uppercase">
          Signups by source
        </p>
        {rows.map((row, i) => {
          const isActive = row.name === activePost;
          return (
            <div key={row.key} className="group relative flex items-center gap-3">
              <span
                className={cn(
                  "flex h-9 w-9 shrink-0 items-center justify-center rounded-[12px] border font-mono text-xs font-bold transition-all duration-300",
                  isActive
                    ? "border-primary/60 bg-primary text-[#101010] scale-105"
                    : "border-white/10 bg-black/30 text-white/60"
                )}
                aria-hidden
              >
                {row.name.slice(0, 1).toUpperCase()}
              </span>
              <span
                className={cn(
                  "w-20 shrink-0 truncate font-mono text-[11px] transition-colors duration-300",
                  isActive ? "font-semibold text-white" : "text-white/50"
                )}
              >
                {row.name}
              </span>
              <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/10">
                <motion.div
                  className="h-full rounded-full bg-primary"
                  initial={{ width: "0%" }}
                  animate={{
                    width: `${row.fill}%`,
                    opacity: isActive ? 1 : 0.4,
                  }}
                  transition={{
                    width: {
                      duration: 0.8,
                      delay: i * 0.1,
                      ease: "easeOut",
                    },
                    opacity: { duration: 0.25 },
                  }}
                />
              </div>
              <span
                className={cn(
                  "w-8 shrink-0 text-right font-mono text-[11px] font-bold",
                  isActive ? "text-white" : "text-white/50"
                )}
              >
                {row.signups}
              </span>
            </div>
          );
        })}
        <div className="mt-auto flex items-center gap-2 pt-2">
          <span className="relative flex h-2 w-2">
            <motion.span
              className="absolute inset-0 rounded-full bg-emerald-400/40"
              animate={{ scale: [1, 2.5, 1], opacity: [0.5, 0, 0.5] }}
              transition={{ repeat: Infinity, duration: 2, ease: "easeInOut" }}
            />
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
          </span>
          <span className="font-mono text-[10px] text-white/40">
            Live attribution active
          </span>
        </div>
      </div>

      <div className="hidden w-px shrink-0 bg-white/10 sm:block" aria-hidden />

      <div className="flex w-full shrink-0 flex-col gap-0 sm:w-[172px]">
        <p className="mb-2.5 font-mono text-[10px] font-bold tracking-widest text-white/40 uppercase">
          Signup log
        </p>
        <div className="flex flex-1 flex-col gap-1.5 overflow-hidden">
          {recentLog.map((entry, qi) => {
            if (!entry) return null;
            return (
              <motion.div
                key={`${entry.key}-${qi}`}
                className="rounded-xl border border-white/10 bg-black/30 px-2.5 py-2"
                initial={{ opacity: 0, y: -8 }}
                animate={{
                  opacity: qi === 0 ? 1 : qi === 1 ? 0.8 : qi === 2 ? 0.5 : 0.25,
                  y: 0,
                }}
                transition={{
                  type: "spring",
                  stiffness: 500,
                  damping: 35,
                  delay: qi * 0.05,
                }}
              >
                <div className="mb-1 flex items-center gap-1">
                  <span
                    className={cn(
                      "rounded-md px-1.5 py-0.5 font-mono text-[8px] font-bold uppercase",
                      channelBadgeClass(entry.channel)
                    )}
                  >
                    {entry.post}
                  </span>
                  <span className="ml-auto font-mono text-[9px] text-white/40 tabular-nums">
                    {entry.time}
                  </span>
                </div>
                <p className="truncate font-mono text-[10px] text-white/70 leading-tight">
                  {entry.text}
                </p>
              </motion.div>
            );
          })}
          {log.length === 0 && (
            <p className="text-xs text-white/40">No signups logged yet.</p>
          )}
        </div>
      </div>
    </div>
  );
}
