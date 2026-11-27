"use client";

import { useEffect, useMemo, useState } from "react";
import { motion } from "framer-motion";
import { cn } from "@/lib/utils";
import type { LinkRecord, SignupRecord } from "@/lib/types";
import { timeAgo } from "@/lib/format";

/**
 * Recent signups feed, adapted from the Vengeance agent bento grid
 * Card3 stacked activity feed: rows cycle every 2400ms, stack at
 * y -68/-38/0/38/68 with scale 1/0.93/0.87 and opacity 1/0.65/0.38,
 * spring stiffness 500 damping 35. The active row expands with full
 * text and a timestamp. Status pills: traced (lime), field (amber),
 * unknown (amber), waiting (zinc). Progress dots grow 4 to 14.
 */

type FeedStatus = "traced" | "field" | "unknown" | "waiting";

interface FeedItem {
  key: string;
  post: string;
  action: string;
  status: FeedStatus;
  time: string;
}

const STATUS_STYLE: Record<
  FeedStatus,
  { pill: string; label: string; dot: string }
> = {
  traced: {
    pill: "bg-primary/15 text-primary",
    label: "Traced",
    dot: "bg-primary",
  },
  field: {
    pill: "bg-amber-400/15 text-amber-300",
    label: "Field",
    dot: "bg-amber-400",
  },
  unknown: {
    pill: "bg-amber-400/15 text-amber-300",
    label: "Unknown",
    dot: "bg-amber-400",
  },
  waiting: {
    pill: "bg-white/10 text-white/50",
    label: "Waiting",
    dot: "bg-white/30",
  },
};

const Y: Record<string, number> = {
  "-2": -68,
  "-1": -38,
  "0": 0,
  "1": 38,
  "2": 68,
};

export default function RecentSignupsFeed({
  links,
  signups,
}: {
  links: LinkRecord[];
  signups: SignupRecord[];
}) {
  // "now" for timeAgo labels: read after mount, never during render.
  const [nowMs, setNowMs] = useState<number | null>(null);

  const items = useMemo<FeedItem[]>(() => {
    const byCode = new Map(links.map((l) => [l.code, l]));
    const rows: FeedItem[] = signups.slice(0, 5).map((s) => {
      if (!s.link_code) {
        return {
          key: `unknown-${s.id}`,
          post: "Unknown",
          action: "Signup with no source, marked unknown",
          status: "unknown" as FeedStatus,
          time: timeAgo(s.created_at, nowMs ?? undefined),
        };
      }
      const link = byCode.get(s.link_code);
      const post = link?.name || s.link_code;
      if (s.source === "field") {
        return {
          key: `field-${s.id}`,
          post,
          action: `Signup found later, field says ${post}`,
          status: "field" as FeedStatus,
          time: timeAgo(s.created_at, nowMs ?? undefined),
        };
      }
      return {
        key: `traced-${s.id}`,
        post,
        action: `New signup traced to ${post}`,
        status: "traced" as FeedStatus,
        time: timeAgo(s.created_at, nowMs ?? undefined),
      };
    });
    // Fill the stack with links still waiting for their first signup.
    const signedUp = new Set(signups.map((s) => s.link_code));
    for (const link of links) {
      if (rows.length >= 5) break;
      if (signedUp.has(link.code)) continue;
      rows.push({
        key: `waiting-${link.code}`,
        post: link.name || link.code,
        action: "Waiting for its first signup",
        status: "waiting",
        time: "",
      });
    }
    return rows;
  }, [links, signups, nowMs]);

  const [activeIdx, setActiveIdx] = useState(0);

  useEffect(() => {
    setNowMs(Date.now());
    if (items.length === 0) return;
    const interval = setInterval(() => {
      setNowMs(Date.now());
      setActiveIdx((prev) => (prev + 1) % items.length);
    }, 2400);
    return () => clearInterval(interval);
  }, [items.length]);

  if (items.length === 0) {
    return (
      <p className="rounded-lg border border-dashed border-white/10 px-4 py-6 text-center text-sm text-white/50">
        No signups yet. Once someone signs up through a link, it appears
        here.
      </p>
    );
  }

  const getSlot = (i: number) => {
    const n = items.length;
    let rel = i - activeIdx;
    if (rel > Math.floor(n / 2)) rel -= n;
    if (rel < -Math.floor(n / 2)) rel += n;
    return rel;
  };

  return (
    <div className="relative flex h-[190px] w-full items-center justify-center overflow-hidden">
      {items.map((item, i) => {
        const slot = getSlot(i);
        const style = STATUS_STYLE[item.status];
        const abs = Math.abs(slot);
        const isActive = slot === 0;
        const isVisible = abs <= 2;
        const yOffset = Y[String(slot)] ?? (slot < 0 ? -120 : 120);
        const scale = isActive ? 1 : abs === 1 ? 0.93 : 0.87;
        const opacity = isActive ? 1 : abs === 1 ? 0.65 : 0.38;
        const zIndex = isActive ? 30 : abs === 1 ? 20 : 10;

        return (
          <motion.div
            key={item.key}
            className="absolute right-0 left-0 mx-auto px-1.5"
            style={{ zIndex }}
            animate={{
              y: isVisible ? yOffset : slot < 0 ? -150 : 150,
              scale,
              opacity: isVisible ? opacity : 0,
            }}
            transition={{
              y: { type: "spring", stiffness: 500, damping: 35 },
              scale: { type: "spring", stiffness: 500, damping: 35 },
              opacity: { duration: 0.25, ease: "easeOut" },
            }}
          >
            <div
              className={cn(
                "flex w-full items-center gap-2.5 rounded-2xl border",
                isActive
                  ? "border-white/10 bg-black/40 px-3 py-2.5"
                  : "border-white/5 bg-white/5 px-2.5 py-1.5"
              )}
            >
              <span
                className={cn(
                  "h-2.5 w-2.5 shrink-0 rounded-full",
                  style.dot
                )}
                aria-hidden
              />
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5">
                  <span
                    className={cn(
                      "font-mono font-semibold text-white leading-none",
                      isActive ? "text-[11px]" : "text-[10px]"
                    )}
                  >
                    {item.post}
                  </span>
                  <span
                    className={cn(
                      "rounded px-1 py-0.5 font-mono font-bold tracking-wide uppercase",
                      style.pill,
                      isActive ? "text-[8px]" : "text-[7px]"
                    )}
                  >
                    {style.label}
                  </span>
                </div>
                {isActive && (
                  <p className="mt-0.5 truncate text-[11px] text-white/50 leading-tight">
                    {item.action}
                  </p>
                )}
              </div>
              {isActive && item.time && (
                <span className="shrink-0 font-mono text-[10px] text-white/40">
                  {item.time}
                </span>
              )}
            </div>
          </motion.div>
        );
      })}

      <div className="absolute bottom-1 left-0 right-0 flex justify-center gap-1">
        {items.map((item, i) => (
          <motion.div
            key={item.key}
            className="rounded-full bg-white/25"
            animate={{
              width: i === activeIdx ? 14 : 4,
              opacity: i === activeIdx ? 0.7 : 0.2,
            }}
            style={{ height: 3 }}
            transition={{ duration: 0.25, ease: "easeOut" }}
          />
        ))}
      </div>
    </div>
  );
}
