"use client";

import { useMemo, useState } from "react";
import { motion } from "framer-motion";
import { cn } from "@/lib/utils";
import { shortUrlFor } from "@/lib/short-link";
import { CHANNELS, type Channel, type LinkRecord, type SignupRecord } from "@/lib/types";
import CopyButton from "./CopyButton";

export { shortUrlFor } from "@/lib/short-link";

export function channelBadgeClass(channel: Channel): string {
  switch (channel) {
    case "Instagram":
      return "bg-violet-500/15 text-violet-300";
    case "X":
      return "bg-sky-500/15 text-sky-300";
    case "Reddit":
      return "bg-emerald-500/15 text-emerald-300";
    case "YouTube":
      return "bg-amber-500/15 text-amber-300";
    default:
      return "bg-white/10 text-white/70";
  }
}

export default function LinksTable({
  links,
  signups,
  onDeleted,
}: {
  links: LinkRecord[];
  signups: SignupRecord[];
  onDeleted?: () => void;
}) {
  const [query, setQuery] = useState("");
  const [channelFilter, setChannelFilter] = useState<Channel | "All">("All");
  const [confirmCode, setConfirmCode] = useState<string | null>(null);
  const [deleteError, setDeleteError] = useState("");
  // Link ids hidden optimistically while their DELETE is in flight
  // (and until the parent refresh drops them from `links`). Keyed by
  // id, not code, so a future link reusing a code is never hidden.
  // Rolled back (un-hidden) if the request fails.
  const [hiddenIds, setHiddenIds] = useState<ReadonlySet<string>>(
    () => new Set()
  );

  const deleteLink = async (link: LinkRecord) => {
    setDeleteError("");
    setConfirmCode(null);
    setHiddenIds((prev) => new Set(prev).add(link.id));
    const rollback = () =>
      setHiddenIds((prev) => {
        const next = new Set(prev);
        next.delete(link.id);
        return next;
      });
    try {
      const res = await fetch("/api/links", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code: link.code }),
        signal: AbortSignal.timeout(10_000),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => null);
        rollback();
        setDeleteError(
          typeof data?.error === "string"
            ? data.error
            : "Could not delete the link. Try again."
        );
        return;
      }
      onDeleted?.();
    } catch {
      rollback();
      setDeleteError("Could not reach the server. Check your connection and try again.");
    }
  };

  const signupCountByCode = useMemo(() => {
    const map = new Map<string, number>();
    for (const s of signups) {
      if (!s.link_code) continue;
      map.set(s.link_code, (map.get(s.link_code) ?? 0) + 1);
    }
    return map;
  }, [signups]);

  const visibleCount = useMemo(
    () => links.filter((link) => !hiddenIds.has(link.id)).length,
    [links, hiddenIds]
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return links.filter((link) => {
      if (hiddenIds.has(link.id)) return false;
      if (channelFilter !== "All" && link.channel !== channelFilter) return false;
      if (!q) return true;
      return (
        link.name.toLowerCase().includes(q) ||
        link.destination.toLowerCase().includes(q) ||
        link.code.toLowerCase().includes(q)
      );
    });
  }, [links, query, channelFilter, hiddenIds]);

  return (
    <motion.section
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25, ease: "easeOut", delay: 0.05 }}
      aria-label="Your links"
      className="rounded-2xl border border-white/10 bg-white/[0.03] p-4 backdrop-blur-sm sm:p-6"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold tracking-tight">Your links</h2>
          <p className="mt-1 text-xs leading-relaxed text-white/50">
            {filtered.length} of {visibleCount} links shown
          </p>
        </div>
      </div>

      <div className="mt-4 flex flex-col gap-3">
        <label className="flex flex-col gap-1.5">
          <span className="sr-only">Search links</span>
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search by post name or destination"
            className="w-full rounded-lg border border-white/10 bg-white/5 px-4 py-2.5 text-sm text-white placeholder:text-white/30 focus:border-primary/60 focus:outline-none"
          />
        </label>
        <div className="flex flex-nowrap gap-1.5 overflow-x-auto pb-1 md:flex-wrap md:overflow-visible md:pb-0 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden" role="group" aria-label="Filter by channel">
          {(["All", ...CHANNELS] as const).map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => setChannelFilter(c)}
              aria-pressed={channelFilter === c}
              className={cn(
                "shrink-0 whitespace-nowrap rounded-full border px-3 py-1.5 md:shrink md:whitespace-normal font-mono text-[11px] font-bold transition-all duration-200 active:scale-[0.97]",
                channelFilter === c
                  ? "border-primary bg-primary text-[#101010]"
                  : "border-white/10 bg-white/5 text-white/60 hover:border-white/25 hover:text-white"
              )}
            >
              {c}
            </button>
          ))}
        </div>
      </div>

      {deleteError && (
        <p className="mt-4 rounded-lg border border-red-500/40 bg-red-500/10 px-4 py-3 text-xs leading-relaxed text-red-300">
          {deleteError}
        </p>
      )}

      {filtered.length === 0 ? (
        <p className="mt-6 rounded-lg border border-dashed border-white/10 px-4 py-6 text-center text-sm text-white/50">
          {visibleCount === 0
            ? "No links yet. Create your first link above."
            : "No links match that search or filter."}
        </p>
      ) : (
        <ul className="mt-4 space-y-3">
          {filtered.map((link, i) => {
            const shortUrl = shortUrlFor(link.code);
            const signupCount = signupCountByCode.get(link.code) ?? 0;
            return (
              <motion.li
                key={link.id}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.25, delay: Math.min(i * 0.05, 0.25), ease: "easeOut" }}
                className="overflow-hidden rounded-xl border border-white/10 bg-black/30 p-3.5 sm:p-4 md:overflow-visible"
              >
                <div className="flex flex-nowrap items-center justify-between gap-2 md:flex-wrap">
                  <div className="flex min-w-0 items-center gap-2 max-md:flex-1 max-md:overflow-hidden">
                    <p className="min-w-0 truncate text-sm font-bold max-md:whitespace-nowrap">
                      {link.name || "Untitled link"}
                    </p>
                    <span
                      className={cn(
                        "shrink-0 rounded-full px-2 py-0.5 font-mono text-[10px] font-bold",
                        channelBadgeClass(link.channel)
                      )}
                    >
                      {link.channel}
                    </span>
                    {link.angle && (
                      <span className="hidden shrink-0 whitespace-nowrap rounded-full border border-primary/40 bg-primary/10 px-2 py-0.5 font-mono text-[10px] font-bold text-primary md:inline-block">
                        {link.angle}
                      </span>
                    )}
                    {link.format && (
                      <span className="hidden shrink-0 whitespace-nowrap rounded-full border border-white/15 bg-white/5 px-2 py-0.5 font-mono text-[10px] font-bold text-white/70 md:inline-block">
                        {link.format}
                      </span>
                    )}
                  </div>
                  <div className="flex shrink-0 gap-3 font-mono text-[11px] max-md:whitespace-nowrap sm:gap-4 sm:text-xs">
                    <span className="text-white/60">
                      <span className="font-bold text-white">{link.clicks}</span> clicks
                    </span>
                    <span className="text-white/60">
                      <span className="font-bold text-primary">{signupCount}</span> signups
                    </span>
                  </div>
                </div>
                <div className="mt-2.5 flex flex-nowrap items-center gap-2 md:flex-wrap">
                  <span className="min-w-0 flex-1 font-mono text-xs text-primary max-md:truncate max-md:whitespace-nowrap md:break-all" title={shortUrl}>
                    {shortUrl}
                  </span>
                  <CopyButton text={shortUrl} label="Copy link" />
                  {confirmCode === link.code ? (
                    <span className="inline-flex shrink-0 items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => deleteLink(link)}
                        className="inline-flex shrink-0 items-center rounded-md border border-red-500/50 bg-red-500/15 px-2.5 py-1.5 font-mono text-[11px] font-bold tracking-wide text-red-300 transition-all duration-200 hover:bg-red-500/25 active:scale-[0.97]"
                      >
                        Confirm delete
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmCode(null)}
                        className="inline-flex shrink-0 items-center rounded-md border border-white/10 bg-white/5 px-2.5 py-1.5 font-mono text-[11px] font-bold tracking-wide text-white/70 transition-all duration-200 hover:text-white active:scale-[0.97]"
                      >
                        Keep
                      </button>
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmCode(link.code)}
                      aria-label={`Delete link ${link.name || link.code}`}
                      className="inline-flex shrink-0 items-center rounded-md border border-white/10 bg-white/5 px-2.5 py-1.5 font-mono text-[11px] font-bold tracking-wide text-white/50 transition-all duration-200 hover:border-red-500/50 hover:text-red-300 active:scale-[0.97]"
                    >
                      Delete
                    </button>
                  )}
                </div>
                <p className="mt-1.5 truncate text-xs text-white/40 max-md:whitespace-nowrap" title={link.destination}>
                  Goes to: {link.destination}
                </p>
              </motion.li>
            );
          })}
        </ul>
      )}
    </motion.section>
  );
}
