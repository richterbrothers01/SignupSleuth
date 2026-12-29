"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { usePathname, useRouter } from "next/navigation";
import Link from "next/link";
import { Settings01Icon } from "hugeicons-react";
import { cn } from "@/lib/utils";
import { isClerkConfigured } from "@/lib/clerk";
import ThemeToggle from "@/components/theme-toggle";
import GitHubStarsButton from "@/components/GitHubStarsButton";
import ProfileDropdown from "@/components/ProfileDropdown";
import CommandPalette from "@/components/command/CommandPalette";
import DashboardSidebar from "./DashboardSidebar";
import MobileTabBar from "./MobileChassis";
import OAuthAttribution from "./OAuthAttribution";
import OAuthOnboarding from "./OAuthOnboarding";
import { PageReadyContext } from "./page-ready";
import {
  AnalyticsSkeleton,
  DashboardSkeleton,
  DonateSkeleton,
  GroupsSkeleton,
  LegalSkeleton,
  SettingsSkeleton,
  SubscribeSkeleton,
} from "./Skeleton";

const PAGE_SKELETON: Partial<Record<ShellPage, () => ReactNode>> = {
  home: () => <DashboardSkeleton />,
  analytics: () => <AnalyticsSkeleton />,
  groups: () => <GroupsSkeleton />,
  settings: () => <SettingsSkeleton />,
  subscribe: () => <SubscribeSkeleton />,
  donate: () => <DonateSkeleton />,
};

export type ShellPage =
  | "home"
  | "analytics"
  | "groups"
  | "settings"
  | "subscribe"
  | "donate"
  | "privacy"
  | "terms"
  | "refund"
  | "payment-terms"
  | "subscription-policy"
  | "taxes"
  | "chargebacks";

/** Which sidebar item is active, from the URL. Unknown paths → none. */
const PATH_TO_PAGE: Record<string, ShellPage> = {
  "/dashboard": "home",
  "/analytics": "analytics",
  "/groups": "groups",
  "/settings": "settings",
  "/subscribe": "subscribe",
  "/donate": "donate",
  "/privacy": "privacy",
  "/terms": "terms",
  "/refund": "refund",
  "/payment-terms": "payment-terms",
  "/subscription-policy": "subscription-policy",
  "/taxes": "taxes",
  "/chargebacks": "chargebacks",
};

const PAGE_TO_PATH: Record<ShellPage, string> = Object.fromEntries(
  Object.entries(PATH_TO_PAGE).map(([path, page]) => [page, path])
) as Record<ShellPage, string>;

/** Pages whose content is ready the moment the route lands (server
 *  rendered, no client fetch to wait for). */
const AUTO_READY: ReadonlySet<ShellPage> = new Set([
  "privacy",
  "terms",
  "refund",
  "payment-terms",
  "subscription-policy",
  "taxes",
  "chargebacks",
]);

const EXPAND_TIMING = {
  transitionDuration: "300ms",
  transitionTimingFunction: "cubic-bezier(0.22, 1, 0.36, 1)",
} as const;

/** Collapse timing: a springy overshoot so the bar bounces and settles. */
const COLLAPSE_TIMING = {
  transitionDuration: "500ms",
  transitionTimingFunction: "cubic-bezier(0.34, 1.56, 0.64, 1)",
} as const;

/**
 * Shared app shell for /dashboard, /analytics, /groups, /settings,
 * /subscribe and /donate: fixed left sidebar (icons-only 76px by
 * default on desktop, expands to 240px on hover, slide-over on mobile)
 * + a slim topbar with the command search, theme toggle, GitHub stars
 * button and profile menu.
 *
 * The shell lives in the shared (app) route-group layout, so it mounts
 * ONCE and persists across navigations — the sidebar never remounts,
 * never replays its entrance, and the glide pill visibly travels between
 * items. Only the main content animates on navigation (a subtle rise +
 * fade, keyed by pathname). The active item comes from the URL, not from
 * a per-page prop.
 *
 * Hover owns the sidebar state now — there is no manual collapse
 * toggle and nothing is persisted. The content margin follows the same
 * width with the same timing, so the page glides with the bar.
 */
export default function DashboardShell({ children }: { children: ReactNode }) {
  const [hovered, setHovered] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  // Phone pages roll up; desktop keeps its original sideways slide.
  const [isPhone, setIsPhone] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia("(max-width: 767px)");
    const sync = () => setIsPhone(mq.matches);
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);
  const pathname = usePathname() ?? "";
  const routeActive: ShellPage | null = PATH_TO_PAGE[pathname] ?? null;
  // Skeleton is NOT compulsory (27 Dec 2026): content shows the
  // moment it is ready. `pending` only moves the pill instantly on
  // click; the skeleton appears solely if the destination is still
  // not ready after 300ms, and it auto-dismisses after 4s at the
  // latest — never a 15s gate hiding loaded content.
  //
  // Root cause of the old ~15s Settings trap: Settings/Subscribe/
  // Donate report ready instantly on mount. That report and this
  // shell's pathname effect re-raising the gate landed in the same
  // React batch (ready -> clear -> re-gate), net gatePath string
  // unchanged, so usePageReady's effect never re-ran and the ready
  // signal was lost until the 15s failsafe. Fix: remember reported-
  // ready paths in a ref and never re-gate a path that already
  // reported ready for this navigation.
  const router = useRouter();
  const [pending, setPending] = useState<{ page: ShellPage; path: string } | null>(null);
  const [showSkeleton, setShowSkeleton] = useState(false);
  const readyPathsRef = useRef<Set<string>>(new Set());
  const active: ShellPage | null = pending?.page ?? routeActive;
  const gate = showSkeleton ? pending : null;

  const onNavigate = useCallback(
    (page: ShellPage) => {
      if (page === routeActive) return;
      readyPathsRef.current.delete(PAGE_TO_PATH[page]);
      setShowSkeleton(false);
      setPending({ page, path: PAGE_TO_PATH[page] });
    },
    [routeActive]
  );

  const reportReady = useCallback((path: string) => {
    readyPathsRef.current.add(path);
    setPending((prev) => (prev && prev.path === path ? null : prev));
    setShowSkeleton(false);
  }, []);

  // Prefetch every main route once the shell is up (idle), so clicks
  // land on already-fetched pages instead of waiting on the network.
  useEffect(() => {
    const paths = ["/dashboard", "/analytics", "/groups", "/subscribe", "/donate", "/settings"];
    const run = () => paths.forEach((path) => router.prefetch(path));
    const idle = window.requestIdleCallback?.(run, { timeout: 2000 });
    if (idle === undefined) {
      const t = setTimeout(run, 500);
      return () => clearTimeout(t);
    }
    return () => window.cancelIdleCallback?.(idle);
  }, [router]);

  // Navigation that did not come through the sidebar (command
  // palette, in-page links, back/forward): track it the same way,
  // unless the page already reported ready (the Settings race) or
  // a click already tracked exactly this path.
  useEffect(() => {
    // A ready mark only counts for the navigation that produced it.
    readyPathsRef.current.forEach((path) => {
      if (path !== pathname) readyPathsRef.current.delete(path);
    });
    if (readyPathsRef.current.has(pathname)) {
      setPending((prev) => (prev && prev.path === pathname ? null : prev));
      return;
    }
    setPending((prev) => {
      if (prev && prev.path === pathname) return prev;
      return routeActive && !AUTO_READY.has(routeActive)
        ? { page: routeActive, path: pathname }
        : null;
    });
    // routeActive is derived from pathname.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname]);

  // Server-rendered pages are ready when the route lands.
  useEffect(() => {
    if (pending && pending.path === pathname && AUTO_READY.has(pending.page)) {
      reportReady(pathname);
    }
  }, [pending, pathname, reportReady]);

  // Skeleton only if still loading after 300ms; hard cap 4s so it
  // can never trap loaded content behind it.
  useEffect(() => {
    if (!pending) {
      setShowSkeleton(false);
      return;
    }
    const show = setTimeout(() => setShowSkeleton(true), 300);
    const cap = setTimeout(() => {
      setShowSkeleton(false);
      setPending(null);
    }, 4_000);
    return () => {
      clearTimeout(show);
      clearTimeout(cap);
    };
  }, [pending]);

  const pageReady = useMemo(
    () => ({ gatePath: pending?.path ?? null, reportReady }),
    [pending, reportReady]
  );

  // Lock body scroll while the mobile drawer is open.
  useEffect(() => {
    document.body.style.overflow = mobileOpen ? "hidden" : "";
    return () => {
      document.body.style.overflow = "";
    };
  }, [mobileOpen]);

  return (
    <div className="dark ss-app-shell relative min-h-screen overflow-x-hidden bg-[#101010] text-white">
      <div aria-hidden="true" className="ss-mobile-gradient pointer-events-none fixed inset-0 z-0 md:hidden" />
      {isClerkConfigured && <OAuthAttribution />}
      {isClerkConfigured && <OAuthOnboarding />}
      <AnimatePresence>
        {mobileOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2, ease: "easeOut" }}
            className="fixed inset-0 z-40 bg-black/50 backdrop-blur-[2px] md:hidden"
            onClick={() => setMobileOpen(false)}
            aria-hidden
          />
        )}
      </AnimatePresence>

      <DashboardSidebar
        active={active}
        expanded={hovered}
        mobileOpen={mobileOpen}
        onHoverChange={setHovered}
        onCloseMobile={() => setMobileOpen(false)}
        onNavigate={onNavigate}
      />

      <div
        style={hovered ? EXPAND_TIMING : COLLAPSE_TIMING}
        className={cn(
          "flex min-h-screen flex-col transition-[margin]",
          hovered ? "md:ml-60" : "md:ml-[76px]"
        )}
      >
        <header className="sticky top-0 z-40 max-md:bg-transparent max-md:backdrop-blur-xl border-b border-white/10 bg-[#101010]/85 backdrop-blur-md">
          <div className="flex items-center gap-2 px-4 py-3 sm:px-6">
            <Link
              href="/settings"
              prefetch
              aria-label="Settings"
              aria-current={pathname === "/settings" ? "page" : undefined}
              onClick={() => onNavigate("settings")}
              className={cn(
                "flex h-11 w-11 shrink-0 items-center justify-center rounded-full border transition-all duration-200 active:scale-[0.94] md:hidden",
                pathname === "/settings"
                  ? "border-primary/60 bg-primary/15 text-primary"
                  : "border-white/10 bg-transparent text-white/70 hover:bg-white/5 hover:text-white"
              )}
            >
              <Settings01Icon className="h-5 w-5" />
            </Link>

            <div className="min-w-0 flex-1">
              <CommandPalette />
            </div>

            <div className="max-md:hidden">
              <ThemeToggle />
            </div>
            <div className="hidden lg:block">
              <GitHubStarsButton />
            </div>
            {isClerkConfigured && <ProfileDropdown />}
          </div>
        </header>

        <main className="relative z-10 mx-auto w-full max-w-6xl flex-1 px-4 py-6 pb-32 sm:px-6 sm:py-8 md:pb-8">
          {/* Skeleton only when loading passes 300ms. Children are
              never hidden behind a gate: they mount and show the
              moment they are ready; the skeleton merely stands in
              while the destination is still loading. */}
          {gate ? (
            <div key={`gate-${gate.page}`} aria-busy="true">
              {(PAGE_SKELETON[gate.page] ?? (() => <LegalSkeleton />))()}
            </div>
          ) : null}
          <PageReadyContext.Provider value={pageReady}>
            <motion.div
              key={pathname}
              initial={isPhone ? { opacity: 0, y: 34 } : { opacity: 0, x: 28 }}
              animate={isPhone ? { opacity: 1, y: 0 } : { opacity: 1, x: 0 }}
              transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
              className={gate ? "hidden" : undefined}
              aria-hidden={gate ? true : undefined}
            >
              {children}
            </motion.div>
          </PageReadyContext.Provider>
        </main>
      </div>
      <MobileTabBar onNavigate={onNavigate} />
    </div>
  );
}
