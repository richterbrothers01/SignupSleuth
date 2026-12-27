"use client";

import { useState } from "react";
import { motion } from "framer-motion";
import { cn } from "@/lib/utils";
import { CHANNELS, FREE_LINK_LIMIT, type Channel, type LinkRecord } from "@/lib/types";
import CopyButton from "./CopyButton";

/**
 * Exact colored brand logos (Simple Icons paths with official brand
 * colours), same circle-expand treatment as COPY FOR AI.
 * Instagram: official gradient. X: white on dark, black on the green
 * selected pill. Reddit: #FF4500. YouTube: #FF0000, white play.
 * Other: neutral dots.
 */
const CHANNEL_PATHS: Partial<Record<Channel, string>> = {
  Instagram: "M7.0301.084c-1.2768.0602-2.1487.264-2.911.5634-.7888.3075-1.4575.72-2.1228 1.3877-.6652.6677-1.075 1.3368-1.3802 2.127-.2954.7638-.4956 1.6365-.552 2.914-.0564 1.2775-.0689 1.6882-.0626 4.947.0062 3.2586.0206 3.6671.0825 4.9473.061 1.2765.264 2.1482.5635 2.9107.308.7889.72 1.4573 1.388 2.1228.6679.6655 1.3365 1.0743 2.1285 1.38.7632.295 1.6361.4961 2.9134.552 1.2773.056 1.6884.069 4.9462.0627 3.2578-.0062 3.668-.0207 4.9478-.0814 1.28-.0607 2.147-.2652 2.9098-.5633.7889-.3086 1.4578-.72 2.1228-1.3881.665-.6682 1.0745-1.3378 1.3795-2.1284.2957-.7632.4966-1.636.552-2.9124.056-1.2809.0692-1.6898.063-4.948-.0063-3.2583-.021-3.6668-.0817-4.9465-.0607-1.2797-.264-2.1487-.5633-2.9117-.3084-.7889-.72-1.4568-1.3876-2.1228C21.2982 1.33 20.628.9208 19.8378.6165 19.074.321 18.2017.1197 16.9244.0645 15.6471.0093 15.236-.005 11.977.0014 8.718.0076 8.31.0215 7.0301.0839m.1402 21.6932c-1.17-.0509-1.8053-.2453-2.2287-.408-.5606-.216-.96-.4771-1.3819-.895-.422-.4178-.6811-.8186-.9-1.378-.1644-.4234-.3624-1.058-.4171-2.228-.0595-1.2645-.072-1.6442-.079-4.848-.007-3.2037.0053-3.583.0607-4.848.05-1.169.2456-1.805.408-2.2282.216-.5613.4762-.96.895-1.3816.4188-.4217.8184-.6814 1.3783-.9003.423-.1651 1.0575-.3614 2.227-.4171 1.2655-.06 1.6447-.072 4.848-.079 3.2033-.007 3.5835.005 4.8495.0608 1.169.0508 1.8053.2445 2.228.408.5608.216.96.4754 1.3816.895.4217.4194.6816.8176.9005 1.3787.1653.4217.3617 1.056.4169 2.2263.0602 1.2655.0739 1.645.0796 4.848.0058 3.203-.0055 3.5834-.061 4.848-.051 1.17-.245 1.8055-.408 2.2294-.216.5604-.4763.96-.8954 1.3814-.419.4215-.8181.6811-1.3783.9-.4224.1649-1.0577.3617-2.2262.4174-1.2656.0595-1.6448.072-4.8493.079-3.2045.007-3.5825-.006-4.848-.0608M16.953 5.5864A1.44 1.44 0 1 0 18.39 4.144a1.44 1.44 0 0 0-1.437 1.4424M5.8385 12.012c.0067 3.4032 2.7706 6.1557 6.173 6.1493 3.4026-.0065 6.157-2.7701 6.1506-6.1733-.0065-3.4032-2.771-6.1565-6.174-6.1498-3.403.0067-6.156 2.771-6.1496 6.1738M8 12.0077a4 4 0 1 1 4.008 3.9921A3.9996 3.9996 0 0 1 8 12.0077",
  X: "M14.234 10.162 22.977 0h-2.072l-7.591 8.824L7.251 0H.258l9.168 13.343L.258 24H2.33l8.016-9.318L16.749 24h6.993zm-2.837 3.299-.929-1.329L3.076 1.56h3.182l5.965 8.532.929 1.329 7.754 11.09h-3.182z",
  Reddit: "M12 0C5.373 0 0 5.373 0 12c0 3.314 1.343 6.314 3.515 8.485l-2.286 2.286C.775 23.225 1.097 24 1.738 24H12c6.627 0 12-5.373 12-12S18.627 0 12 0Zm4.388 3.199c1.104 0 1.999.895 1.999 1.999 0 1.105-.895 2-1.999 2-.946 0-1.739-.657-1.947-1.539v.002c-1.147.162-2.032 1.15-2.032 2.341v.007c1.776.067 3.4.567 4.686 1.363.473-.363 1.064-.58 1.707-.58 1.547 0 2.802 1.254 2.802 2.802 0 1.117-.655 2.081-1.601 2.531-.088 3.256-3.637 5.876-7.997 5.876-4.361 0-7.905-2.617-7.998-5.87-.954-.447-1.614-1.415-1.614-2.538 0-1.548 1.255-2.802 2.803-2.802.645 0 1.239.218 1.712.585 1.275-.79 2.881-1.291 4.64-1.365v-.01c0-1.663 1.263-3.034 2.88-3.207.188-.911.993-1.595 1.959-1.595Zm-8.085 8.376c-.784 0-1.459.78-1.506 1.797-.047 1.016.64 1.429 1.426 1.429.786 0 1.371-.369 1.418-1.385.047-1.017-.553-1.841-1.338-1.841Zm7.406 0c-.786 0-1.385.824-1.338 1.841.047 1.017.634 1.385 1.418 1.385.785 0 1.473-.413 1.426-1.429-.046-1.017-.721-1.797-1.506-1.797Zm-3.703 4.013c-.974 0-1.907.048-2.77.135-.147.015-.241.168-.183.305.483 1.154 1.622 1.964 2.953 1.964 1.33 0 2.47-.81 2.953-1.964.057-.137-.037-.29-.184-.305-.863-.087-1.795-.135-2.769-.135Z",
  YouTube: "M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z",
};

function ChannelLogo({
  channel,
  selected,
}: {
  channel: Channel;
  selected: boolean;
}) {
  if (channel === "Other") {
    return (
      <svg aria-hidden="true" viewBox="0 0 24 24" className="h-4 w-4 shrink-0" fill={selected ? "#101010" : "rgba(255,255,255,0.65)"}>
        <circle cx="5" cy="12" r="2.2" />
        <circle cx="12" cy="12" r="2.2" />
        <circle cx="19" cy="12" r="2.2" />
      </svg>
    );
  }
  const fill =
    channel === "Instagram"
      ? "url(#instagram-brand-gradient)"
      : channel === "X"
        ? selected
          ? "#000000"
          : "#ffffff"
        : channel === "Reddit"
          ? "#FF4500"
          : "#FF0000";
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" className="h-4 w-4 shrink-0">
      {channel === "Instagram" && (
        <defs>
          <linearGradient
            id="instagram-brand-gradient"
            x1="0"
            y1="24"
            x2="24"
            y2="0"
            gradientUnits="userSpaceOnUse"
          >
            <stop offset="0" stopColor="#feda75" />
            <stop offset="0.35" stopColor="#fa7e1e" />
            <stop offset="0.6" stopColor="#d62976" />
            <stop offset="0.85" stopColor="#962fbf" />
            <stop offset="1" stopColor="#4f5bd5" />
          </linearGradient>
        </defs>
      )}
      <path d={CHANNEL_PATHS[channel]} fill={fill} />
      {channel === "YouTube" && (
        <path d="M9.545 15.568V8.432L15.818 12z" fill="#ffffff" />
      )}
    </svg>
  );
}

const CHANNEL_WIDTHS: Record<Channel, number> = {
  Instagram: 112,
  X: 54,
  Reddit: 86,
  YouTube: 98,
  Other: 78,
};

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
  const [hoverChannel, setHoverChannel] = useState<Channel | null>(null);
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
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <h2 className="text-lg font-bold tracking-tight">Create a link</h2>
          <p className="mt-1 text-xs leading-relaxed text-white/50">
            One link per post. Type your domain only — we find your signup
            page and land the link there, so every signup is traced back to
            that post.
          </p>
        </div>
        <span className="shrink-0 rounded-full border border-white/10 bg-white/5 px-3 py-1.5 font-mono text-[11px] font-bold whitespace-nowrap text-white/70">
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
            <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Channel">
              {CHANNELS.map((c) => {
                const expanded = hoverChannel === c;
                const selected = channel === c;
                return (
                  <motion.button
                    key={c}
                    type="button"
                    onClick={() => setChannel(c)}
                    onHoverStart={() => setHoverChannel(c)}
                    onHoverEnd={() => setHoverChannel(null)}
                    onFocus={() => setHoverChannel(c)}
                    onBlur={() => setHoverChannel(null)}
                    aria-pressed={selected}
                    aria-label={c}
                    title={c}
                    whileTap={{ scale: 0.94 }}
                    initial={false}
                    animate={{ width: expanded ? CHANNEL_WIDTHS[c] : 36 }}
                    transition={{ type: "spring", stiffness: 420, damping: 20, mass: 0.75 }}
                    className={cn(
                      "inline-flex h-9 shrink-0 items-center gap-2 overflow-hidden rounded-full border pr-0 pl-[9px] text-xs font-bold whitespace-nowrap transition-colors duration-150",
                      selected
                        ? "border-primary bg-primary text-[#101010]"
                        : "border-white/12 bg-white/[0.04] text-white/75 hover:border-white/25 hover:text-white"
                    )}
                  >
                    <ChannelLogo channel={c} selected={selected} />
                    <motion.span
                      aria-hidden="true"
                      initial={false}
                      animate={{ opacity: expanded ? 1 : 0, x: expanded ? 0 : -4 }}
                      transition={{ duration: 0.16, ease: "easeOut" }}
                    >
                      {c}
                    </motion.span>
                  </motion.button>
                );
              })}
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
