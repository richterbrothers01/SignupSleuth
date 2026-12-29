"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { cn } from "@/lib/utils";
import Link from "next/link";
import { motion } from "framer-motion";
import OnboardingCard from "@/components/dashboard/OnboardingCard";
import CreateLinkCard from "@/components/dashboard/CreateLinkCard";
import LinksTable from "@/components/dashboard/LinksTable";
import ConnectSiteCard from "@/components/dashboard/ConnectSiteCard";
import SignupsSection from "@/components/dashboard/SignupsSection";
import DashboardUserChip from "@/components/dashboard/DashboardUserChip";
import MobileMinimalOverview from "@/components/dashboard/MobileMinimalOverview";
import { usePageReady } from "@/components/dashboard/page-ready";
import { isClerkConfigured } from "@/lib/clerk";
import { FREE_LINK_LIMIT, type LinkRecord, type SignupRecord } from "@/lib/types";

export default function DashboardPage() {
  const [links, setLinks] = useState<LinkRecord[]>([]);
  const [signups, setSignups] = useState<SignupRecord[]>([]);
  const [demo, setDemo] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [linksView, setLinksView] = useState(false);
  useEffect(() => {
    const sync = () => setLinksView(window.location.hash === "#your-links");
    sync();
    window.addEventListener("hashchange", sync);
    return () => window.removeEventListener("hashchange", sync);
  }, []);

  const refresh = useCallback(async () => {
    try {
      const [linksRes, signupsRes] = await Promise.all([
        fetch("/api/links", { signal: AbortSignal.timeout(10_000) }),
        fetch("/api/signups?limit=1000", { signal: AbortSignal.timeout(10_000) }),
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

  // Shell owns the only skeleton; reveal this page when data lands.
  usePageReady(!loading);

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

  // Minimal phone graph: signups per day, last 7 days. "now" is read
  // in an effect (never during render) for Next.js prerendering.
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => {
    setNow(new Date());
  }, []);
  const signupSeries = useMemo(() => {
    if (!now) return [];
    const days: { label: string; value: number; key: string }[] = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date(now);
      d.setHours(0, 0, 0, 0);
      d.setDate(d.getDate() - i);
      days.push({
        key: `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`,
        label: d.toLocaleDateString("en-US", { weekday: "narrow" }),
        value: 0,
      });
    }
    const byKey = new Map(days.map((d) => [d.key, d]));
    for (const s of signups) {
      const created = new Date(s.created_at);
      if (Number.isNaN(created.getTime())) continue;
      const bucket = byKey.get(
        `${created.getFullYear()}-${created.getMonth()}-${created.getDate()}`
      );
      if (bucket) bucket.value += 1;
    }
    return days.map(({ label, value }) => ({ label, value }));
  }, [signups, now]);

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
    <>
      {demo && (
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.25, ease: "easeOut" }}
          className="mb-4 rounded-xl border border-amber-400/30 bg-amber-400/10 px-4 py-3 text-xs leading-relaxed text-amber-200"
        >
          Demo data: Neon is not connected yet, so links and signups
          shown here are sample data and reset when the server restarts.
          Connect Neon to persist real data.
        </motion.div>
      )}

      {loadError && (
        <p className="mb-4 rounded-xl border border-red-500/40 bg-red-500/10 px-4 py-3 text-xs leading-relaxed text-red-300">
          {loadError}
        </p>
      )}

      <div className={cn("mb-6 flex flex-wrap items-start justify-between gap-3", linksView && "max-md:hidden")}>
        <div>
          <h1 className="text-2xl font-bold tracking-tight max-md:sr-only sm:text-3xl">
            Which post brought each signup
          </h1>
          <p className="mt-1 text-sm text-white/50 max-md:hidden">
            One link per post. A plain list of signups, grouped by post.
          </p>
          {isClerkConfigured && <DashboardUserChip />}
        </div>
      </div>

      {/* Phone: minimal flat overview, no gradient hero. Connect your
          site sits below it. PC keeps the stats grid underneath. */}
      {!loading && !linksView && (
        <MobileMinimalOverview
          signupsTraced={signups.length}
          clicks={totalClicks}
          conversion={
            totalClicks > 0
              ? `${((signups.length / totalClicks) * 100).toFixed(1)}%`
              : "—"
          }
          linksCount={links.length}
          linksLimit={FREE_LINK_LIMIT}
          series={signupSeries}
          seriesTitle="Signup activity"
          seriesCaption={
            topPost
              ? `Last 7 days · Top: ${topPost.name}`
              : "Last 7 days"
          }
        />
      )}

      <div
        className="mb-4 hidden grid-cols-2 gap-3 md:grid lg:grid-cols-4"
        aria-busy={loading}
      >
        {loading && <span className="sr-only">Loading your stats…</span>}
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
              {stat.value}
            </p>
          </motion.div>
        ))}
      </div>

      <div className="space-y-4">
        <div className="hidden md:block"><OnboardingCard progress={progress} /></div>
        {/* Phone creates from the + in the bottom bar; the card is desktop-only. */}
        <div className="hidden md:block">
          <CreateLinkCard linksUsed={links.length} onCreated={handleCreated} />
        </div>
        <div id="your-links" className={cn("scroll-mt-24", !linksView && "max-md:hidden")}>
          <LinksTable links={links} signups={signups} onDeleted={refresh} />
        </div>
        <div className={cn(linksView && "max-md:hidden")}><ConnectSiteCard /></div>
        {/* Desktop keeps signups on the dashboard; phone reads them in Analytics. */}
        <div className="hidden md:block"><SignupsSection links={links} signups={signups} /></div>
      </div>

      <footer className="mt-8 flex flex-wrap max-md:hidden items-center justify-between gap-3 border-t border-white/10 pt-5 pb-2">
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
          <Link href="/?home=1" className="text-white/50 hover:text-primary">
            Home
          </Link>
        </nav>
      </footer>
    </>
  );
}
