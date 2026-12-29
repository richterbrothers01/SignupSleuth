"use client";

/**
 * Minimal phone overview (29 Dec 2026, user ref: APIXER dashboard).
 * Flat cards, no gradient, no fancy hero: 2x2 stats (signups traced,
 * clicks, conversion, your links) + a minimal pill-bar signup graph.
 * Phone only (md:hidden); PC keeps its existing stats/graphs.
 * Shared by Dashboard and Analytics so both show the same numbers.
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
  seriesTitle = "Signups",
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
  const cards = [
    { label: "Signups traced", value: String(signupsTraced) },
    { label: "Clicks", value: String(clicks) },
    { label: "Conversion rate", value: conversion },
    {
      label: "Your links",
      value: linksLimit ? `${linksCount} of ${linksLimit}` : String(linksCount),
    },
  ];
  const max = Math.max(1, ...series.map((p) => p.value));
  // Keep the graph readable: at most the last 14 buckets on phone.
  const points = series.slice(-14);

  return (
    <section className="ss-minimal mb-4 md:hidden" aria-label="Overview">
      <div className="grid grid-cols-2 gap-3">
        {cards.map((card, i) => (
          <motion.div
            key={card.label}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35, delay: i * 0.05, ease: EASE }}
            className="ss-minimal-card rounded-[20px] p-4"
          >
            <p className="ss-minimal-muted text-[13px]">{card.label}</p>
            <p className="mt-1.5 truncate text-[26px] leading-none font-bold tracking-tight tabular-nums">
              {card.value}
            </p>
          </motion.div>
        ))}
      </div>

      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35, delay: 0.2, ease: EASE }}
        className="ss-minimal-card mt-3 rounded-[20px] p-4"
      >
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
            <div
              className="mt-4 flex h-32 items-end gap-1.5"
              role="img"
              aria-label={`${seriesTitle}: ${points
                .map((p) => `${p.label} ${p.value}`)
                .join(", ")}`}
            >
              {points.map((point, i) => (
                <div
                  key={`${point.label}-${i}`}
                  className="ss-minimal-track relative h-full min-w-0 flex-1 rounded-full"
                  title={`${point.label}: ${point.value} signups`}
                >
                  <motion.div
                    initial={{ height: 0 }}
                    animate={{
                      height:
                        point.value === 0
                          ? "10%"
                          : `${Math.max(14, (point.value / max) * 100)}%`,
                    }}
                    transition={{
                      duration: 0.5,
                      delay: 0.25 + i * 0.03,
                      ease: EASE,
                    }}
                    className="ss-minimal-bar absolute inset-x-0 bottom-0 rounded-full"
                  />
                </div>
              ))}
            </div>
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
      </motion.div>
    </section>
  );
}
