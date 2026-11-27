"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import { SignOutButton } from "@clerk/nextjs";
import LogoMark from "@/components/landing/logo";
import ThemeToggle from "@/components/theme-toggle";
import OnboardingCard from "@/components/dashboard/OnboardingCard";
import CreateLinkCard from "@/components/dashboard/CreateLinkCard";
import LinksTable from "@/components/dashboard/LinksTable";
import SignupsSection from "@/components/dashboard/SignupsSection";
import SettingsCard from "@/components/dashboard/SettingsCard";
import DashboardUserChip from "@/components/dashboard/DashboardUserChip";
import { isClerkConfigured } from "@/lib/clerk";
import { FREE_LINK_LIMIT, type LinkRecord, type SignupRecord } from "@/lib/types";

export default function DashboardPage() {
  const [links, setLinks] = useState<LinkRecord[]>([]);
  const [signups, setSignups] = useState<SignupRecord[]>([]);
  const [demo, setDemo] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");

  const refresh = useCallback(async () => {
    try {
      const [linksRes, signupsRes] = await Promise.all([
        fetch("/api/links"),
        fetch("/api/signups"),
      ]);
      if (!linksRes.ok || !signupsRes.ok) {
        setLoadError("Could not load your dashboard data. Try refreshing.");
        return;
      }
      const linksData = await linksRes.json();
      const signupsData = await signupsRes.json();
      setLinks(Array.isArray(linksData.links) ? linksData.links : []);
      setSignups(Array.isArray(signupsData.signups) ? signupsData.signups : []);
      setDemo(Boolean(linksData.demo || signupsData.demo));
      setLoadError("");
    } catch {
      setLoadError("Could not load your dashboard data. Try refreshing.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const handleCreated = useCallback((link: LinkRecord) => {
    setLinks((prev) => [link, ...prev]);
  }, []);

  const totalClicks = useMemo(
    () => links.reduce((sum, l) => sum + l.clicks, 0),
    [links]
  );

  const topPost = useMemo(() => {
    const counts = new Map<string, number>();
    for (const s of signups) {
      if (!s.link_code) continue;
      counts.set(s.link_code, (counts.get(s.link_code) ?? 0) + 1);
    }
    let best: LinkRecord | null = null;
    let bestCount = 0;
    for (const link of links) {
      const count = counts.get(link.code) ?? 0;
      if (count > bestCount) {
        best = link;
        bestCount = count;
      }
    }
    return best ? { name: best.name || best.code, count: bestCount } : null;
  }, [links, signups]);

  const progress = useMemo(
    () => ({
      hasLink: links.length > 0,
      hasClick: totalClicks > 0,
      hasSignup: signups.length > 0,
    }),
    [links, totalClicks, signups]
  );

  const stats = [
    { label: "Signups", value: String(signups.length) },
    { label: "Clicks", value: String(totalClicks) },
    {
      label: "Links used",
      value: `${links.length} of ${FREE_LINK_LIMIT}`,
    },
    {
      label: "Top post",
      value: topPost ? `${topPost.name} (${topPost.count})` : "None yet",
    },
  ];

  return (
    <main className="dark min-h-screen overflow-x-hidden bg-[#101010] text-white">
      <header className="sticky top-0 z-50 border-b border-white/10 bg-[#101010]/85 backdrop-blur-md">
        <div className="mx-auto flex w-full max-w-6xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <Link href="/" className="flex min-w-0 items-center gap-3">
            <LogoMark />
            <span className="truncate font-mono text-sm font-bold tracking-widest uppercase">
              SignupSleuth
            </span>
            <span className="hidden rounded-full border border-primary/40 bg-primary/10 px-2.5 py-0.5 font-mono text-[10px] font-bold tracking-widest text-primary uppercase sm:inline-block">
              Dashboard
            </span>
          </Link>
          <nav className="flex shrink-0 items-center gap-2">
            <ThemeToggle />
            <button
              type="button"
              onClick={refresh}
              className="rounded-lg border border-white/10 bg-white/5 px-3 py-2 font-mono text-[11px] font-bold tracking-wide text-white/70 transition-colors duration-200 hover:border-white/25 hover:text-white active:scale-[0.97]"
            >
              Refresh
            </button>
            {isClerkConfigured && (
              <SignOutButton redirectUrl="/">
                <button
                  type="button"
                  className="rounded-lg border border-white/10 bg-white/5 px-3 py-2 font-mono text-[11px] font-bold tracking-wide text-white/70 transition-colors duration-200 hover:border-white/25 hover:text-white active:scale-[0.97]"
                >
                  Sign out
                </button>
              </SignOutButton>
            )}
            <Link
              href="/"
              className="rounded-lg bg-primary px-4 py-2 font-mono text-[11px] font-bold tracking-widest text-[#101010] uppercase transition-colors duration-200 hover:bg-primary/90 active:scale-[0.97]"
            >
              Home
            </Link>
          </nav>
        </div>
      </header>

      <div className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6 sm:py-8">
        {demo && (
          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.25, ease: "easeOut" }}
            className="mb-4 rounded-xl border border-amber-400/30 bg-amber-400/10 px-4 py-3 text-xs leading-relaxed text-amber-200"
          >
            Demo data: Supabase is not connected yet, so links and signups
            shown here are sample data and reset when the server restarts.
            Connect Supabase to persist real data.
          </motion.div>
        )}

        {loadError && (
          <p className="mb-4 rounded-xl border border-red-500/40 bg-red-500/10 px-4 py-3 text-xs leading-relaxed text-red-300">
            {loadError}
          </p>
        )}

        <div className="mb-6">
          <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
            Which post brought each signup
          </h1>
          <p className="mt-1 text-sm text-white/50">
            One link per post. A plain list of signups, grouped by post.
          </p>
          {isClerkConfigured && <DashboardUserChip />}
        </div>

        <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
          {stats.map((stat, i) => (
            <motion.div
              key={stat.label}
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{
                duration: 0.25,
                delay: Math.min(i * 0.05, 0.2),
                ease: "easeOut",
              }}
              className="rounded-2xl border border-white/10 bg-white/[0.03] p-4 backdrop-blur-sm"
            >
              <p className="font-mono text-[10px] font-bold tracking-widest text-white/40 uppercase">
                {stat.label}
              </p>
              <p className="mt-2 truncate font-mono text-xl font-bold tracking-tight">
                {loading ? "..." : stat.value}
              </p>
            </motion.div>
          ))}
        </div>

        <div className="space-y-4">
          <OnboardingCard progress={progress} />
          <CreateLinkCard linksUsed={links.length} onCreated={handleCreated} />
          <LinksTable links={links} signups={signups} onDeleted={refresh} />
          <SignupsSection links={links} signups={signups} />
          <SettingsCard />
        </div>

        <footer className="mt-8 flex flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-5 pb-2">
          <p className="text-xs text-white/40">
            SignupSleuth. Free for {FREE_LINK_LIMIT} links. Pro is $9 a month.
          </p>
          <nav className="flex gap-4 text-xs">
            <Link href="/terms" className="text-white/50 hover:text-primary">
              Terms
            </Link>
            <Link href="/privacy" className="text-white/50 hover:text-primary">
              Privacy
            </Link>
            <Link href="/" className="text-white/50 hover:text-primary">
              Home
            </Link>
          </nav>
        </footer>
      </div>
    </main>
  );
}
