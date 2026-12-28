"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { cn } from "@/lib/utils";
import type { LinkRecord } from "@/lib/types";
import ChannelLogo from "./ChannelLogo";

/**
 * Custom link picker for Analytics — replaces the native <select>
 * (browser-blue highlight, no logos). Premium dark menu matching the
 * dashboard: channel logo, post name, short code, clicks/signups,
 * search when there are many links, full keyboard support.
 */
export default function LinkSelect({
  links,
  signupCounts,
  value,
  onChange,
}: {
  links: LinkRecord[];
  signupCounts: Record<string, number>;
  value: string;
  onChange: (code: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [highlight, setHighlight] = useState(0);
  const ref = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);

  const selected = links.find((l) => l.code === value) ?? null;
  const showSearch = links.length > 8;

  const options = useMemo(() => {
    const q = query.trim().toLowerCase();
    const filtered = q
      ? links.filter(
          (l) =>
            (l.name || "").toLowerCase().includes(q) ||
            l.code.toLowerCase().includes(q) ||
            l.channel.toLowerCase().includes(q) ||
            l.destination.toLowerCase().includes(q)
        )
      : links;
    // "all" is always first and always available.
    return [{ code: "all", link: null as LinkRecord | null }, ...filtered.map((link) => ({ code: link.code, link }))];
  }, [links, query]);

  useEffect(() => {
    if (!open) return;
    setQuery("");
    setHighlight(Math.max(0, options.findIndex((o) => o.code === value)));
    if (showSearch) requestAnimationFrame(() => searchRef.current?.focus());
    const onDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  useEffect(() => {
    listRef.current
      ?.querySelector(`[data-index="${highlight}"]`)
      ?.scrollIntoView({ block: "nearest" });
  }, [highlight]);

  const pick = (code: string) => {
    onChange(code);
    setOpen(false);
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (!open) {
      if (e.key === "ArrowDown" || e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        setOpen(true);
      }
      return;
    }
    if (e.key === "Escape") setOpen(false);
    else if (e.key === "ArrowDown") {
      e.preventDefault();
      setHighlight((h) => Math.min(h + 1, options.length - 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setHighlight((h) => Math.max(h - 1, 0));
    } else if (e.key === "Enter") {
      e.preventDefault();
      const option = options[highlight];
      if (option) pick(option.code);
    }
  };

  const totalClicks = links.reduce((sum, l) => sum + l.clicks, 0);
  const totalSignups = Object.values(signupCounts).reduce((a, b) => a + b, 0);

  return (
    <div ref={ref} className="relative" onKeyDown={onKeyDown}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label="Link"
        className={cn(
          "flex min-w-56 items-center gap-2.5 rounded-lg border bg-white/[0.03] px-3.5 py-2.5 text-sm text-white transition-colors duration-200",
          open ? "border-primary/60" : "border-white/10 hover:border-white/25"
        )}
      >
        {selected ? (
          <ChannelLogo channel={selected.channel} />
        ) : (
          <span className="flex h-4 w-4 shrink-0 items-center justify-center text-primary">
            <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="m12 2 9 5-9 5-9-5 9-5Z" />
              <path d="m3 12 9 5 9-5" />
              <path d="m3 17 9 5 9-5" />
            </svg>
          </span>
        )}
        <span className="min-w-0 flex-1 truncate text-left font-medium">
          {selected ? selected.name || selected.code : "All links"}
        </span>
        {selected && (
          <span className="shrink-0 font-mono text-[11px] text-white/40">
            {selected.code}
          </span>
        )}
        <svg
          viewBox="0 0 24 24"
          aria-hidden="true"
          className={cn("h-4 w-4 shrink-0 text-white/50 transition-transform duration-200", open && "rotate-180")}
          fill="none"
          stroke="currentColor"
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="m6 9 6 6 6-6" />
        </svg>
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: -6, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -6, scale: 0.98 }}
            transition={{ duration: 0.15, ease: "easeOut" }}
            className="absolute top-full left-0 z-50 mt-2 w-80 max-w-[calc(100vw-2rem)] overflow-hidden rounded-xl border border-white/10 bg-[#171717] shadow-[0_24px_48px_-12px_rgba(0,0,0,0.6)]"
            role="listbox"
            aria-label="Links"
          >
            {showSearch && (
              <div className="border-b border-white/10 p-2">
                <input
                  ref={searchRef}
                  type="text"
                  value={query}
                  onChange={(e) => {
                    setQuery(e.target.value);
                    setHighlight(0);
                  }}
                  placeholder="Search links..."
                  className="w-full rounded-lg border border-white/10 bg-white/5 px-3 py-2 text-sm text-white placeholder:text-white/30 focus:border-primary/60 focus:outline-none"
                />
              </div>
            )}
            <div ref={listRef} className="max-h-80 overflow-y-auto p-1.5">
              {options.map((option, i) => {
                const isSelected = option.code === value;
                const link = option.link;
                return (
                  <button
                    key={option.code}
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    data-index={i}
                    onMouseEnter={() => setHighlight(i)}
                    onClick={() => pick(option.code)}
                    className={cn(
                      "flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left transition-colors duration-150",
                      i === highlight && "bg-white/5",
                      isSelected && "bg-primary/10"
                    )}
                  >
                    {link ? (
                      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-white/10 bg-white/[0.04]">
                        <ChannelLogo channel={link.channel} />
                      </span>
                    ) : (
                      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-primary/40 bg-primary/10 text-primary">
                        <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                          <path d="m12 2 9 5-9 5-9-5 9-5Z" />
                          <path d="m3 12 9 5 9-5" />
                          <path d="m3 17 9 5 9-5" />
                        </svg>
                      </span>
                    )}
                    <span className="min-w-0 flex-1">
                      <span className={cn("block truncate text-sm font-medium", isSelected ? "text-primary" : "text-white")}>
                        {link ? link.name || link.code : "All links"}
                      </span>
                      <span className="block truncate font-mono text-[11px] text-white/40">
                        {link ? `${link.channel} · ${link.code}` : `${links.length} links`}
                      </span>
                    </span>
                    <span className="shrink-0 text-right font-mono text-[11px] leading-tight text-white/40">
                      <span className="block">
                        {link ? link.clicks : totalClicks} clicks
                      </span>
                      <span className="block text-primary/80">
                        {link ? (signupCounts[link.code] ?? 0) : totalSignups} signups
                      </span>
                    </span>
                    {isSelected && (
                      <svg viewBox="0 0 24 24" aria-hidden="true" className="h-4 w-4 shrink-0 text-primary" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M20 6 9 17l-5-5" />
                      </svg>
                    )}
                  </button>
                );
              })}
              {options.length === 1 && query && (
                <p className="px-3 py-4 text-center text-xs text-white/40">
                  No links match &ldquo;{query}&rdquo;.
                </p>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
