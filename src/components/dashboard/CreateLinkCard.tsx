"use client";

import { useState } from "react";
import { motion } from "framer-motion";
import { cn } from "@/lib/utils";
import { CHANNELS, FREE_LINK_LIMIT, type Channel, type LinkRecord } from "@/lib/types";
import CopyButton from "./CopyButton";

interface CreatedLink {
  url: string;
  code: string;
  name: string;
  pageTitle: string | null;
  destination: string | null;
  detectedSignupPage: boolean;
  warning: string | null;
}

export default function CreateLinkCard({
  linksUsed,
  onCreated,
  groupId,
  defaultDestination,
}: {
  linksUsed: number;
  onCreated: (link: LinkRecord, url: string) => void;
  /** When set, the link is created inside this group. */
  groupId?: string;
  /** Prefilled destination, e.g. the group's site. Still editable. */
  defaultDestination?: string;
}) {
  const [destination, setDestination] = useState(defaultDestination ?? "");
  const [name, setName] = useState("");
  const [channel, setChannel] = useState<Channel>("Instagram");
  const [error, setError] = useState("");
  const [created, setCreated] = useState<CreatedLink | null>(null);
  const [busy, setBusy] = useState(false);

  const atLimit = linksUsed >= FREE_LINK_LIMIT;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setCreated(null);
    if (!destination.trim()) {
      setError("Type your site domain, like yoursite.com.");
      return;
    }
    setBusy(true);
    try {
      const res = await fetch("/api/links", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          destination: destination.trim(),
          name: name.trim() || undefined,
          channel,
          ...(groupId ? { groupId } : {}),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(
          typeof data?.error === "string"
            ? data.error
            : "Could not create the link. Try again."
        );
        return;
      }
      setCreated({
        url: data.url as string,
        code: data.code as string,
        name: (data.link?.name as string) || name.trim() || "Untitled link",
        pageTitle: typeof data?.pageTitle === "string" ? data.pageTitle : null,
        destination:
          typeof data?.destination === "string" ? data.destination : null,
        detectedSignupPage: data?.detectedSignupPage === true,
        warning: typeof data?.warning === "string" ? data.warning : null,
      });
      onCreated(data.link as LinkRecord, data.url as string);
      setDestination("");
      setName("");
    } catch {
      setError("Could not reach the server. Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <motion.section
      id="create-link"
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25, ease: "easeOut" }}
      aria-label="Create a link"
      className="rounded-2xl border border-white/10 bg-white/[0.03] p-5 backdrop-blur-sm sm:p-6"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold tracking-tight">Create a link</h2>
          <p className="mt-1 text-xs leading-relaxed text-white/50">
            One link per post. Type your domain only — we find your signup
            page and land the link there, so every signup is traced back to
            that post.
          </p>
        </div>
        <span className="rounded-full border border-white/10 bg-white/5 px-3 py-1.5 font-mono text-[11px] font-bold text-white/70">
          Free for {FREE_LINK_LIMIT} links: {linksUsed} of {FREE_LINK_LIMIT} used
        </span>
      </div>

      <form onSubmit={submit} className="mt-5 flex flex-col gap-3">
        <label className="flex flex-col gap-1.5">
          <span className="font-mono text-[10px] font-bold tracking-widest text-white/40 uppercase">
            Your site domain
          </span>
          <div className="flex w-full items-center rounded-lg border border-white/10 bg-white/5 px-4 focus-within:border-primary/60">
            <span className="shrink-0 font-mono text-sm text-white/40">
              https://
            </span>
            <input
              type="text"
              value={destination}
              onChange={(e) =>
                setDestination(
                  e.target.value.replace(/^https?:\/\//i, "")
                )
              }
              placeholder="yoursite.com"
              inputMode="url"
              autoComplete="off"
              className="w-full bg-transparent py-3 text-sm text-white placeholder:text-white/30 focus:outline-none"
            />
          </div>
          <span className="text-xs text-white/40">
            We check the site and find your signup page automatically.
          </span>
        </label>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <label className="flex flex-col gap-1.5">
            <span className="font-mono text-[10px] font-bold tracking-widest text-white/40 uppercase">
              Post name (optional)
            </span>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Reel 15"
              maxLength={80}
              className="w-full rounded-lg border border-white/10 bg-white/5 px-4 py-3 text-sm text-white placeholder:text-white/30 focus:border-primary/60 focus:outline-none"
            />
          </label>

          <div className="flex flex-col gap-1.5">
            <span className="font-mono text-[10px] font-bold tracking-widest text-white/40 uppercase">
              Channel
            </span>
            <div className="flex flex-wrap gap-1.5" role="group" aria-label="Channel">
              {CHANNELS.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setChannel(c)}
                  aria-pressed={channel === c}
                  className={cn(
                    "rounded-full border px-3 py-2 font-mono text-[11px] font-bold transition-all duration-200 active:scale-[0.97]",
                    channel === c
                      ? "border-primary bg-primary text-[#101010]"
                      : "border-white/10 bg-white/5 text-white/60 hover:border-white/25 hover:text-white"
                  )}
                >
                  {c}
                </button>
              ))}
            </div>
          </div>
        </div>

        {error && (
          <p className="rounded-lg border border-red-500/40 bg-red-500/10 px-4 py-3 text-xs leading-relaxed text-red-300">
            {error}
          </p>
        )}

        {created && (
          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.25, ease: "easeOut" }}
            className="rounded-xl border border-primary/40 bg-primary/10 px-4 py-4"
          >
            <p className="text-sm font-bold text-primary">
              Link created for {created.name}
            </p>
            {created.pageTitle && (
              <p className="mt-1 text-xs leading-relaxed text-white/60">
                Verified: {created.pageTitle}
              </p>
            )}
            {created.destination && (
              <p className="mt-1 text-xs leading-relaxed text-white/60">
                {created.detectedSignupPage
                  ? "Signup page found: "
                  : "Lands on: "}
                <span className="font-mono text-white/80">
                  {created.destination}
                </span>
              </p>
            )}
            {created.warning && (
              <p className="mt-2 rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs leading-relaxed text-amber-300">
                {created.warning}
              </p>
            )}
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <span className="min-w-0 flex-1 break-all font-mono text-sm font-bold text-white">
                {created.url}
              </span>
              <CopyButton text={created.url} />
            </div>
            <p className="mt-2.5 flex flex-wrap items-center gap-2 text-xs text-white/50">
              Short code
              <span className="rounded-md border border-primary/40 bg-[#101010] px-2 py-1 font-mono text-xs font-bold tracking-wide text-primary">
                {created.code}
              </span>
              <span>on signupsleuth.vercel.app</span>
            </p>
          </motion.div>
        )}

        <button
          type="submit"
          disabled={busy || atLimit}
          className="mt-1 rounded-lg bg-primary px-6 py-3.5 font-mono text-xs font-bold tracking-widest text-[#101010] uppercase transition-all duration-200 hover:bg-primary/90 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-40"
        >
          {busy
            ? "Finding your signup page..."
            : atLimit
              ? "Free limit reached"
              : "Create short link"}
        </button>
        {atLimit && (
          <p className="text-xs leading-relaxed text-white/50">
            You have used all {FREE_LINK_LIMIT} free links. Pro is $9 a month
            for unlimited links.
          </p>
        )}
      </form>
    </motion.section>
  );
}
