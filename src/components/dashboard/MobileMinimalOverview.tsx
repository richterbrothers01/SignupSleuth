"use client";

/**
 * Minimal phone dashboard overview (29 Dec 2026, user ref: APIXER).
 * Flat cards, no gradient, no fancy hero: 2x2 stats (signups traced,
 * clicks, conversion, your links) + ONE signup-activity graph, the
 * up/down line one. No duplicate signup divs. Dashboard only;
 * Analytics keeps its original organization untouched.
 * Phone only (md:hidden); PC keeps its existing stats/graphs.
 */
import { motion } from "framer-motion";

export type MinimalSeriesPoint = { label: string; value: number };

const EASE = [0.22, 1, 0.36, 1] as const;

export default function MobileMinimalOverview({
  signupsTraced,
  clicks,
  conversion,
  linksCount,
  linksLimit,
  series,
  seriesTitle = "Signup activity",
  seriesCaption,
}: {
  signupsTraced: number;
  clicks: number;
  conversion: string;
  linksCount: number;
  linksLimit?: number;
  series: MinimalSeriesPoint[];
  seriesTitle?: string;
  seriesCaption?: string;
}) {
  void linksCount; void linksLimit;
  const cards = [
    { label: "Signups", value: String(signupsTraced) },
    { label: "Clicks", value: String(clicks) },
    { label: "Conversion rate", value: conversion },
  ];
  const max = Math.max(1, ...series.map((p) => p.value));
  // Keep the graph readable: at most the last 14 buckets on phone.
  const points = series.slice(-14);

  return (
    <section className="ss-minimal mb-4 md:hidden" aria-label="Signup activity">
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35, ease: EASE }}
        className="ss-minimal-card rounded-[20px] p-4"
      >
        <div className="grid grid-cols-3 gap-2.5">
          {cards.map((card, i) => (
            <motion.div
              key={card.label}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.35, delay: i * 0.05, ease: EASE }}
              className="rounded-2xl bg-black p-3 text-white"
              style={{ backgroundColor: "#000000", backgroundImage: "none", color: "#ffffff" }}
            >
              <p className="truncate text-[11px] text-white/55">{card.label}</p>
              <p className="mt-1 truncate text-[22px] leading-none font-bold tracking-tight tabular-nums">{card.value}</p>
              <svg viewBox="0 0 64 18" className="mt-2 h-[18px] w-full" aria-hidden="true" preserveAspectRatio="none">
                <motion.path d="M2,14 L14,9 L26,12 L38,5 L50,8 L62,3" fill="none" className="ss-minimal-line" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 0.7, delay: 0.15 + i * 0.05, ease: EASE }} />
              </svg>
            </motion.div>
          ))}
        </div>
        <div className="mt-4">
        <div className="flex items-baseline justify-between gap-3">
          <h2 className="text-[15px] font-bold tracking-tight">{seriesTitle}</h2>
          {seriesCaption && (
            <p className="ss-minimal-muted truncate text-xs">{seriesCaption}</p>
          )}
        </div>

        {points.length === 0 ? (
          <p className="ss-minimal-muted mt-4 text-sm">
            No signups yet. Share a link and they will show here.
          </p>
        ) : (
          <>
            <svg
              viewBox="0 0 320 128"
              className="mt-4 h-32 w-full"
              role="img"
              aria-label={`${seriesTitle}: ${points
                .map((p) => `${p.label} ${p.value}`)
                .join(", ")}`}
              preserveAspectRatio="none"
            >
              {(() => {
                const coords = points.map((point, i) => ({
                  x: points.length === 1 ? 160 : 8 + (i * 304) / (points.length - 1),
                  y: 112 - (point.value / max) * 96,
                  value: point.value,
                  label: point.label,
                }));
                const line = coords
                  .map((c, i) => `${i === 0 ? "M" : "L"}${c.x},${c.y}`)
                  .join(" ");
                return (
                  <>
                    <path
                      d={`${line} L${coords[coords.length - 1].x},120 L${coords[0].x},120 Z`}
                      className="ss-minimal-area"
                    />
                    <motion.path
                      d={line}
                      fill="none"
                      className="ss-minimal-line"
                      strokeWidth={2.5}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      initial={{ pathLength: 0 }}
                      animate={{ pathLength: 1 }}
                      transition={{ duration: 0.7, delay: 0.25, ease: EASE }}
                    />
                    {coords.map((c, i) => (
                      <circle
                        key={`${c.label}-${i}`}
                        cx={c.x}
                        cy={c.y}
                        r={3}
                        className="ss-minimal-dot"
                      >
                        <title>{`${c.label}: ${c.value} signups`}</title>
                      </circle>
                    ))}
                  </>
                );
              })()}
            </svg>
            <div className="mt-2 flex gap-1.5">
              {points.map((point, i) => (
                <p
                  key={`${point.label}-label-${i}`}
                  className="ss-minimal-muted min-w-0 flex-1 truncate text-center text-[10px]"
                >
                  {point.label}
                </p>
              ))}
            </div>
          </>
        )}
        </div>
      </motion.div>
    </section>
  );
}
