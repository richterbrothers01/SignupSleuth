"use client";

import { useMemo } from "react";
import { motion } from "framer-motion";
import { cn } from "@/lib/utils";
import type { LinkRecord, SignupRecord } from "@/lib/types";
import SignupBars from "./SignupBars";
import RecentSignupsFeed from "./RecentSignupsFeed";
import SourcesBars from "./SourcesBars";
import { channelBadgeClass } from "./LinksTable";

interface GroupedRow {
  key: string;
  name: string;
  channel: LinkRecord["channel"] | "Other";
  total: number;
  viaLink: number;
  viaField: number;
  unknown: boolean;
}

export default function SignupsSection({
  links,
  signups,
}: {
  links: LinkRecord[];
  signups: SignupRecord[];
}) {
  const grouped = useMemo<GroupedRow[]>(() => {
    const byCode = new Map(links.map((l) => [l.code, l]));
    const groups = new Map<string, GroupedRow>();
    let unknownTotal = 0;
    let unknownField = 0;
    for (const s of signups) {
      if (!s.link_code) {
        unknownTotal += 1;
        if (s.source === "field") unknownField += 1;
        continue;
      }
      const link = byCode.get(s.link_code);
      const key = s.link_code;
      const row =
        groups.get(key) ??
        ({
          key,
          name: link?.name || s.link_code,
          channel: link?.channel ?? "Other",
          total: 0,
          viaLink: 0,
          viaField: 0,
          unknown: false,
        } as GroupedRow);
      row.total += 1;
      if (s.source === "field") row.viaField += 1;
      else row.viaLink += 1;
      groups.set(key, row);
    }
    const list = [...groups.values()].sort((a, b) => b.total - a.total);
    // Unknown signups stay visible in their own row, never hidden.
    if (unknownTotal > 0) {
      list.push({
        key: "unknown",
        name: "Unknown",
        channel: "Other",
        total: unknownTotal,
        viaLink: 0,
        viaField: unknownField,
        unknown: true,
      });
    }
    return list;
  }, [links, signups]);

  const totalClicks = links.reduce((sum, l) => sum + l.clicks, 0);
  const topPosts = grouped.filter((g) => !g.unknown).slice(0, 4);
  const maxTop = Math.max(1, ...topPosts.map((p) => p.total));

  return (
    <div className="space-y-4">
      <motion.section
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.25, ease: "easeOut" }}
        aria-label="Signups by post"
        className="rounded-2xl border border-white/10 bg-white/[0.03] p-5 backdrop-blur-sm sm:p-6"
      >
        <h2 className="text-lg font-bold tracking-tight">Signups by post</h2>
        <p className="mt-1 text-xs leading-relaxed text-white/50">
          Every signup grouped by the post that brought it. Unknown signups
          are shown here too, so nothing is hidden.
        </p>

        {grouped.length === 0 ? (
          <p className="mt-6 rounded-lg border border-dashed border-white/10 px-4 py-6 text-center text-sm text-white/50">
            No signups yet. Share a link and the first signup will land
            here.
          </p>
        ) : (
          <ul className="mt-4 space-y-2.5">
            {grouped.map((row, i) => (
              <motion.li
                key={row.key}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{
                  duration: 0.25,
                  delay: Math.min(i * 0.05, 0.25),
                  ease: "easeOut",
                }}
                className={cn(
                  "flex flex-wrap items-center justify-between gap-2 rounded-xl border px-4 py-3",
                  row.unknown
                    ? "border-amber-400/30 bg-amber-400/5"
                    : "border-white/10 bg-black/30"
                )}
              >
                <div className="flex min-w-0 items-center gap-2">
                  <p className="truncate text-sm font-bold">
                    {row.name}
                  </p>
                  {!row.unknown && (
                    <span
                      className={cn(
                        "shrink-0 rounded-full px-2 py-0.5 font-mono text-[10px] font-bold",
                        channelBadgeClass(row.channel)
                      )}
                    >
                      {row.channel}
                    </span>
                  )}
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <span className="font-mono text-sm">
                    <span className="font-bold text-primary">{row.total}</span>
                    <span className="text-white/50"> signups</span>
                  </span>
                  {row.viaLink > 0 && (
                    <span className="rounded-full bg-primary/15 px-2 py-0.5 font-mono text-[10px] font-bold text-primary">
                      via link
                    </span>
                  )}
                  {row.viaField > 0 && (
                    <span className="rounded-full bg-amber-400/15 px-2 py-0.5 font-mono text-[10px] font-bold text-amber-300">
                      via field
                    </span>
                  )}
                </div>
                {row.unknown && (
                  <p className="w-full text-xs leading-relaxed text-amber-200/70">
                    {row.total} signups, source not traced. These came in
                    without a link, usually found through the
                    &quot;where did you hear about us&quot; field.
                  </p>
                )}
              </motion.li>
            ))}
          </ul>
        )}
      </motion.section>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <SignupActivityCard signups={signups} totalClicks={totalClicks} />

        <motion.section
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.25, ease: "easeOut", delay: 0.08 }}
          aria-label="Recent signups"
          className="rounded-2xl border border-white/10 bg-white/[0.03] p-5 backdrop-blur-sm sm:p-6"
        >
          <h3 className="text-base font-bold tracking-tight">Recent signups</h3>
          <p className="mt-1 text-xs text-white/50">
            Every signup as it lands, with the post it came from.
          </p>
          <div className="mt-4">
            <RecentSignupsFeed links={links} signups={signups} />
          </div>
        </motion.section>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <motion.section
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.25, ease: "easeOut", delay: 0.05 }}
          aria-label="Sources"
          className="rounded-2xl border border-white/10 bg-white/[0.03] p-5 backdrop-blur-sm sm:p-6"
        >
          <h3 className="text-base font-bold tracking-tight">Sources</h3>
          <p className="mt-1 text-xs text-white/50">
            Which channel and post each signup came from, plus the ones the
            field caught.
          </p>
          <div className="mt-4">
            <SourcesBars links={links} signups={signups} />
          </div>
        </motion.section>

        <motion.section
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.25, ease: "easeOut", delay: 0.08 }}
          aria-label="Top posts"
          className="rounded-2xl border border-white/10 bg-white/[0.03] p-5 backdrop-blur-sm sm:p-6"
        >
          <h3 className="text-base font-bold tracking-tight">Top posts</h3>
          <p className="mt-1 text-xs text-white/50">
            Your best posts ranked by signups, not views.
          </p>
          {topPosts.length === 0 ? (
            <p className="mt-6 rounded-lg border border-dashed border-white/10 px-4 py-6 text-center text-sm text-white/50">
              No ranked posts yet.
            </p>
          ) : (
            <ol className="mt-4 space-y-3">
              {topPosts.map((post, i) => (
                <motion.li
                  key={post.key}
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{
                    duration: 0.25,
                    delay: Math.min(i * 0.05, 0.25),
                    ease: "easeOut",
                  }}
                  className="rounded-xl border border-white/10 bg-black/30 p-3"
                >
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex min-w-0 items-center gap-2.5">
                      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-primary font-mono text-xs font-bold text-[#101010]">
                        {i + 1}
                      </span>
                      <span className="truncate font-mono text-sm font-semibold">
                        {post.name}
                      </span>
                    </div>
                    <span className="shrink-0 font-mono text-sm">
                      <span className="font-bold text-primary">{post.total}</span>
                      <span className="text-white/50"> signups</span>
                    </span>
                  </div>
                  <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                    <motion.div
                      className="h-full rounded-full bg-primary"
                      initial={{ width: "0%" }}
                      animate={{ width: `${(post.total / maxTop) * 100}%` }}
                      transition={{ duration: 0.5, delay: 0.2 + i * 0.08, ease: "easeOut" }}
                    />
                  </div>
                </motion.li>
              ))}
            </ol>
          )}
        </motion.section>
      </div>
    </div>
  );
}

/**
 * The exact Signup activity card from Analytics, shared verbatim.
 * Analytics renders it with the original two boxes; the phone
 * dashboard renders this same component with showConversion, which
 * adds the third Conversion rate box. One component, no recreation.
 */
export function SignupActivityCard({
  signups,
  totalClicks,
  showConversion = false,
  className,
}: {
  signups: SignupRecord[];
  totalClicks: number;
  showConversion?: boolean;
  className?: string;
}) {
  return (
    <motion.section
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25, ease: "easeOut", delay: 0.05 }}
      aria-label="Signup activity"
      className={cn(
        "rounded-2xl border border-white/10 bg-white/[0.03] p-5 backdrop-blur-sm sm:p-6",
        className
      )}
    >
      <h3 className="text-base font-bold tracking-tight">Signup activity</h3>
      <p className="mt-1 text-xs text-white/50">
        Signups and clicks per post, live, for this week.
      </p>
      <div className="mt-4 h-[260px]">
        <SignupBars
          signups={signups}
          totalClicks={totalClicks}
          showConversion={showConversion}
        />
      </div>
    </motion.section>
  );
}
