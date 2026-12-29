"use client";

import { useEffect, useMemo, useState } from "react";
import { motion } from "framer-motion";
import { cn } from "@/lib/utils";
import type { SignupRecord } from "@/lib/types";

/**
 * Per-post signup bars, adapted from the Vengeance agent bento grid
 * Card2 pattern: 7 bars whose heights animate through a keyframe array
 * (repeat Infinity), stat cards that slide on hover with a spring, a
 * hatched background, and a sparkline drawn with motion.path.
 */

const DAYS = ["MON", "TUE", "WED", "THU", "FRI", "SAT", "SUN"];

function dayIndex(iso: string, now: Date): number {
  const d = new Date(iso);
  const today = new Date(now);
  today.setHours(0, 0, 0, 0);
  const day = new Date(d);
  day.setHours(0, 0, 0, 0);
  const diff = Math.round((today.getTime() - day.getTime()) / 86_400_000);
  return diff;
}

export default function SignupBars({
  signups,
  totalClicks,
  showConversion = false,
}: {
  signups: SignupRecord[];
  totalClicks: number;
  // Phone dashboard only: a third box, an exact duplicate of the
  // Clicks box (same style, spring slide, sparkline) labelled
  // Conversion rate. Analytics/PC keep the original two boxes.
  showConversion?: boolean;
}) {
  // "now" is read only after mount (useEffect), never during render:
  // Next.js prerendering errors on `new Date()` in a Client Component.
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => {
    setNow(new Date());
  }, []);

  const bars = useMemo(() => {
    // Before mount there is no "now" yet; flat bars until then.
    if (now === null) return [8, 8, 8, 8, 8, 8, 8];
    const counts = [0, 0, 0, 0, 0, 0, 0];
    for (const s of signups) {
      const diff = dayIndex(s.created_at, now);
      if (diff >= 0 && diff < 7) counts[6 - diff] += 1;
    }
    const max = Math.max(1, ...counts);
    return counts.map((c) => Math.max(8, Math.round((c / max) * 90)));
  }, [signups, now]);

  const totalSignups = signups.length;
  const [activeIdx, setActiveIdx] = useState(0);
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const statCount = showConversion ? 3 : 2;
  useEffect(() => {
    const interval = setInterval(() => {
      setActiveIdx((prev) => (prev + 1) % statCount);
    }, 3000);
    return () => clearInterval(interval);
  }, [statCount]);

  const stats = [
    { label: "Signups", value: String(totalSignups), trend: "this week" },
    { label: "Clicks", value: String(totalClicks), trend: "this week" },
    ...(showConversion
      ? [
          {
            label: "Conversion rate",
            value:
              totalClicks > 0
                ? `${((totalSignups / totalClicks) * 100).toFixed(1)}%`
                : "—",
            trend: "this week",
          },
        ]
      : []),
  ];

  return (
    <div className="flex h-full w-full flex-col gap-3.5 justify-between">
      <div className={cn("flex pt-[0.625rem] pr-[0.625rem] pb-0.5 pl-0.5", showConversion ? "gap-2.5" : "gap-4")}>
        {stats.map((s, i) => {
          const isActive = i === activeIdx || hoveredIdx === i;
          return (
            <div key={s.label} className={cn("relative flex-1 select-none", showConversion ? "h-[96px]" : "h-[76px]")}>
              <div
                className="absolute inset-0 rounded-xl border border-white/10 bg-white/5 text-white/10"
                style={{
                  backgroundImage:
                    "repeating-linear-gradient(45deg, transparent, transparent 6px, currentColor 6px, currentColor 7px)",
                }}
              />
              <motion.div
                className={cn(
                  "absolute inset-0 flex h-full w-full cursor-pointer rounded-xl border border-white/10 bg-[#171717]",
                  showConversion
                    ? "flex-col items-start justify-between gap-1 p-2.5"
                    : "items-center justify-between gap-3 p-3"
                )}
                animate={{
                  x: isActive ? "0.5rem" : "0rem",
                  y: isActive ? "-0.5rem" : "0rem",
                }}
                transition={{ type: "spring", stiffness: 200, damping: 16 }}
                onMouseEnter={() => setHoveredIdx(i)}
                onMouseLeave={() => setHoveredIdx(null)}
              >
                <div className="flex min-w-0 flex-col">
                  <span className={cn("font-mono text-[8px] text-white/50 uppercase leading-none whitespace-nowrap", showConversion ? "tracking-wide" : "tracking-widest")}>
                    {s.label}
                  </span>
                  <span className="mt-1.5 font-mono text-base font-bold text-white leading-none tracking-tight">
                    {s.value}
                  </span>
                  <span className="mt-2 font-mono text-[8px] text-white/40">
                    {s.trend}
                  </span>
                </div>
                <div className={cn("flex shrink-0 items-center justify-center", showConversion ? "h-5 w-10 self-end" : "h-6 w-12")}>
                  <svg className="h-full w-full overflow-visible" viewBox="0 0 48 24">
                    <motion.path
                      d={
                        i === 0
                          ? "M 0 18 L 16 11 L 32 14 L 48 4"
                          : "M 0 4 L 16 12 L 32 8 L 48 18"
                      }
                      fill="none"
                      stroke="currentColor"
                      className="text-white/25"
                      strokeWidth="1"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      initial={{ pathLength: 0 }}
                      animate={{ pathLength: 1 }}
                      transition={{ duration: 0.8, delay: 0.2 + i * 0.15, ease: "easeOut" }}
                    />
                    {(i === 0
                      ? [
                          { x: 0, y: 18 },
                          { x: 16, y: 11 },
                          { x: 32, y: 14 },
                          { x: 48, y: 4 },
                        ]
                      : [
                          { x: 0, y: 4 },
                          { x: 16, y: 12 },
                          { x: 32, y: 8 },
                          { x: 48, y: 18 },
                        ]
                    ).map((pt, idx) => (
                      <motion.circle
                        key={idx}
                        cx={pt.x}
                        cy={pt.y}
                        r="1.5"
                        className="fill-[#171717] stroke-white/30"
                        strokeWidth="1"
                        initial={{ scale: 0, opacity: 0 }}
                        animate={{ scale: 1, opacity: 1 }}
                        transition={{ delay: 0.5 + idx * 0.08, duration: 0.25 }}
                      />
                    ))}
                  </svg>
                </div>
              </motion.div>
            </div>
          );
        })}
      </div>

      <div className="flex min-h-[90px] flex-1 items-end gap-2.5 px-0.5">
        {bars.map((h, i) => (
          <div
            key={i}
            className={cn(
              "relative h-full flex-1 overflow-hidden rounded-xl border border-white/10 bg-white/5 text-white/10"
            )}
            style={{
              backgroundImage:
                "repeating-linear-gradient(45deg, transparent, transparent 6px, currentColor 6px, currentColor 7px)",
            }}
          >
            <motion.div
              className="absolute right-0 bottom-0 left-0 rounded-t-[10px] border-x border-t border-primary/80 bg-primary"
              initial={{ height: "0%" }}
              animate={{
                height: [
                  `${h}%`,
                  `${Math.min(95, h + 15)}%`,
                  `${Math.max(10, h - 20)}%`,
                  `${Math.min(90, h + 8)}%`,
                  `${h}%`,
                ],
              }}
              transition={{
                repeat: Infinity,
                duration: 3 + (i % 3) * 0.8,
                ease: "easeInOut",
                delay: i * 0.1,
              }}
            />
          </div>
        ))}
      </div>

      <div className="flex gap-2.5 px-0.5">
        {DAYS.map((d, i) => (
          <p
            key={i}
            className="flex-1 text-center font-mono text-[8px] font-medium text-white/40"
          >
            {d}
          </p>
        ))}
      </div>
      <p className="text-center font-mono text-[10px] text-white/40">
        Signups per day, last 7 days
      </p>
    </div>
  );
}
