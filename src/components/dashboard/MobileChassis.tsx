"use client";

/**
 * Mobile chassis (29 Dec 2026, user spec): whitish grey-green
 * bottom bar Feed / Analytics / Links / + / Groups / Subscribe /
 * Donate with a physics pill, bottom sheets, push screens.
 * Desktop is untouched — everything here is md:hidden.
 * Animations are transform/opacity only with springs, so no jank;
 * the shell still owns the single skeleton.
 */
import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import { Add01Icon, Analytics01Icon, Folder01Icon, HeartAddIcon, Home01Icon, Link01Icon, Rocket01Icon } from "hugeicons-react";
import { cn } from "@/lib/utils";
import {
  ANGLE_PRESETS,
  CHANNELS,
  FORMAT_PRESETS,
  type Channel,
} from "@/lib/types";
import CopyButton from "./CopyButton";

const SHEET_SPRING = { type: "spring", stiffness: 380, damping: 36 } as const;

export function BottomSheet({
  open,
  onClose,
  title,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
}) {
  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener("keydown", onKey);
    };
  }, [open, onClose]);

  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-[70] md:hidden" role="dialog" aria-modal="true" aria-label={title}>
          <motion.button
            type="button"
            aria-label="Close"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            onClick={onClose}
            className="absolute inset-0 h-full w-full bg-black/60 backdrop-blur-[3px]"
          />
          <motion.div
            initial={{ y: "105%" }}
            animate={{ y: 0 }}
            exit={{ y: "105%" }}
            transition={SHEET_SPRING}
            drag="y"
            dragConstraints={{ top: 0, bottom: 0 }}
            dragElastic={{ top: 0, bottom: 0.6 }}
            onDragEnd={(_, info) => {
              if (info.offset.y > 90 || info.velocity.y > 500) onClose();
            }}
            className="absolute inset-x-0 bottom-0 max-h-[88dvh] overflow-y-auto rounded-t-[28px] border-t border-white/12 bg-[#141414] px-5 pt-3 pb-[max(1.25rem,env(safe-area-inset-bottom))] shadow-[0_-24px_60px_rgba(0,0,0,0.55)]"
          >
            <div className="mx-auto mb-4 h-1.5 w-11 rounded-full bg-white/20" aria-hidden="true" />
            <h2 className="text-lg font-bold tracking-tight text-white">{title}</h2>
            <div className="mt-4">{children}</div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}

function ChipRow({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: readonly string[];
  value: string;
  onChange: (v: string) => void;
}) {
  return (
    <div>
      <p className="font-mono text-[10px] font-bold tracking-widest text-white/40 uppercase">
        {label}
      </p>
      <div className="mt-2 flex flex-wrap gap-1.5">
        {options.map((option) => {
          const selected = value === option;
          return (
            <motion.button
              key={option}
              type="button"
              whileTap={{ scale: 0.93 }}
              aria-pressed={selected}
              onClick={() => onChange(selected ? "" : option)}
              className={cn(
                "min-h-11 rounded-full border px-3.5 text-xs font-bold transition-colors duration-150",
                selected
                  ? "border-primary bg-primary text-[#101010]"
                  : "border-white/12 bg-white/[0.04] text-white/70"
              )}
            >
              {option}
            </motion.button>
          );
        })}
      </div>
    </div>
  );
}

function CreateSheetForm({ onDone }: { onDone: () => void }) {
  const router = useRouter();
  const [destination, setDestination] = useState("");
  const [name, setName] = useState("");
  const [channel, setChannel] = useState<Channel>("Instagram");
  const [angle, setAngle] = useState("");
  const [format, setFormat] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [createdUrl, setCreatedUrl] = useState("");

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setBusy(true);
    try {
      const res = await fetch("/api/links", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          destination: destination.trim(),
          name: name.trim() || undefined,
          channel,
          angle: angle || undefined,
          format: format || undefined,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(
          typeof data?.error === "string" ? data.error : "Could not create the link."
        );
        return;
      }
      setCreatedUrl(typeof data.url === "string" ? data.url : "");
      router.refresh();
    } catch {
      setError("Could not reach the server.");
    } finally {
      setBusy(false);
    }
  };

  if (createdUrl) {
    return (
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
        className="rounded-2xl border border-primary/40 bg-primary/10 p-4"
      >
        <p className="text-sm font-bold text-primary">Link created</p>
        <p className="mt-2 break-all font-mono text-sm font-bold text-white">
          {createdUrl}
        </p>
        <div className="mt-4 flex gap-2">
          <CopyButton text={createdUrl} label="Copy link" />
          <button
            type="button"
            onClick={onDone}
            className="min-h-11 flex-1 rounded-lg bg-primary px-4 font-mono text-[11px] font-bold tracking-widest text-[#101010] uppercase active:scale-[0.97]"
          >
            Done
          </button>
        </div>
      </motion.div>
    );
  }

  const input =
    "min-h-12 w-full rounded-xl border border-white/10 bg-white/5 px-4 text-base text-white placeholder:text-white/30 focus:border-primary/60 focus:outline-none";
  return (
    <form onSubmit={submit} className="space-y-4">
      <label className="block">
        <span className="font-mono text-[10px] font-bold tracking-widest text-white/40 uppercase">
          Your site domain
        </span>
        <div className="mt-1.5 flex items-center rounded-xl border border-white/10 bg-white/5 px-4 focus-within:border-primary/60">
          <span className="shrink-0 font-mono text-sm text-white/40">https://</span>
          <input
            value={destination}
            onChange={(e) => setDestination(e.target.value.replace(/^https?:\/\//i, ""))}
            placeholder="yoursite.com"
            inputMode="url"
            autoComplete="off"
            className="min-h-12 w-full bg-transparent text-base text-white placeholder:text-white/30 focus:outline-none"
          />
        </div>
      </label>
      <input
        value={name}
        onChange={(e) => setName(e.target.value)}
        placeholder="Post name (optional)"
        maxLength={80}
        className={input}
      />
      <ChipRow label="Channel" options={CHANNELS} value={channel} onChange={(v) => v && setChannel(v as Channel)} />
      <ChipRow label="Angle" options={ANGLE_PRESETS} value={angle} onChange={setAngle} />
      <ChipRow label="Format" options={FORMAT_PRESETS} value={format} onChange={setFormat} />
      {error && (
        <p className="rounded-xl border border-red-500/40 bg-red-500/10 px-4 py-3 text-xs text-red-300">
          {error}
        </p>
      )}
      <motion.button
        type="submit"
        whileTap={{ scale: 0.98 }}
        disabled={busy || !destination.trim()}
        className="min-h-13 w-full rounded-xl bg-primary py-3.5 font-mono text-xs font-bold tracking-widest text-[#101010] uppercase disabled:opacity-40"
      >
        {busy ? "Finding your signup page…" : "Create short link"}
      </motion.button>
    </form>
  );
}

export default function MobileTabBar({
  onNavigate,
}: {
  onNavigate?: (page: "home" | "analytics" | "groups" | "subscribe" | "donate") => void;
}) {
  const pathname = usePathname() ?? "";
  const [createOpen, setCreateOpen] = useState(false);
  const [hash, setHash] = useState("");
  useEffect(() => {
    const sync = () => setHash(window.location.hash);
    sync();
    window.addEventListener("hashchange", sync);
    return () => window.removeEventListener("hashchange", sync);
  }, [pathname]);

  const tabs = [
    { key: "feed", label: "Feed", href: "/dashboard", icon: Home01Icon, page: "home" as const, active: pathname === "/dashboard" && hash !== "#your-links" },
    { key: "analytics", label: "Analytics", href: "/analytics", icon: Analytics01Icon, page: "analytics" as const, active: pathname === "/analytics" },
    { key: "links", label: "Links", href: "/dashboard#your-links", icon: Link01Icon, page: "home" as const, active: pathname === "/dashboard" && hash === "#your-links" },
    { key: "groups", label: "Groups", href: "/groups", icon: Folder01Icon, page: "groups" as const, active: pathname === "/groups" },
    { key: "subscribe", label: "Subscribe", href: "/subscribe", icon: Rocket01Icon, page: "subscribe" as const, active: pathname === "/subscribe" },
    { key: "donate", label: "Donate", href: "/donate", icon: HeartAddIcon, page: "donate" as const, active: pathname === "/donate" },
  ];
  const renderTab = (tab: (typeof tabs)[number]) => {
    const Icon = tab.icon;
    return (
      <Link
        key={tab.key}
        href={tab.href}
        prefetch
        aria-current={tab.active ? "page" : undefined}
        aria-label={tab.key === "links" ? "Your links" : tab.key === "groups" ? "Link Groups" : tab.label}
        onClick={() => { if (!tab.active) onNavigate?.(tab.page); }}
        className={cn(
          "relative flex min-h-14 min-w-0 flex-1 flex-col items-center justify-center gap-0.5 rounded-full px-0.5 text-[9px] font-bold transition-colors duration-200",
          tab.active ? "text-[#1c2b12]" : "text-[#43543a]/70"
        )}
      >
        {tab.active && (
          <motion.span
            layoutId="mobile-tab-pill"
            transition={{ type: "spring", stiffness: 420, damping: 30, mass: 0.9 }}
            className="absolute inset-x-0.5 top-1.5 bottom-1.5 rounded-full bg-white/85 shadow-[0_6px_18px_rgba(74,124,32,0.25),inset_0_1px_0_rgba(255,255,255,0.9)]"
          />
        )}
        <Icon className="relative h-[22px] w-[22px] shrink-0" />
        <span className="relative max-w-full truncate">{tab.label}</span>
      </Link>
    );
  };

  return (
    <>
      <nav
        aria-label="Mobile navigation"
        className="fixed inset-x-0 bottom-0 z-[60] px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] md:hidden"
      >
        <div
          className="mx-auto flex max-w-xl items-stretch rounded-full border border-white/70 px-1.5 shadow-[0_18px_44px_rgba(46,74,28,0.35),inset_0_1px_0_rgba(255,255,255,0.95)] backdrop-blur-xl"
          style={{ background: "linear-gradient(135deg, rgba(248,251,241,0.94) 0%, rgba(233,240,221,0.92) 48%, rgba(207,224,184,0.94) 100%)" }}
        >
          {tabs.slice(0, 3).map(renderTab)}
          <div className="flex w-14 shrink-0 items-center justify-center">
            <motion.button
              type="button"
              aria-label="Create a link"
              whileTap={{ scale: 0.9 }}
              transition={SHEET_SPRING}
              onClick={() => setCreateOpen(true)}
              className="-mt-5 flex h-12 w-12 items-center justify-center rounded-full bg-primary text-[#101010] shadow-[0_12px_28px_rgba(101,163,13,0.5),inset_0_1px_0_rgba(255,255,255,0.6)] ring-4 ring-[#eef4e3]"
            >
              <Add01Icon className="h-7 w-7" />
            </motion.button>
          </div>
          {tabs.slice(3).map(renderTab)}
        </div>
      </nav>

      <BottomSheet open={createOpen} onClose={() => setCreateOpen(false)} title="Create a link">
        <CreateSheetForm onDone={() => setCreateOpen(false)} />
      </BottomSheet>
    </>
  );
}
