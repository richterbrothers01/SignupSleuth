"use client";

import { useEffect, useState, type ReactNode } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { usePathname } from "next/navigation";
import { Menu01Icon } from "hugeicons-react";
import { cn } from "@/lib/utils";
import { isClerkConfigured } from "@/lib/clerk";
import ThemeToggle from "@/components/theme-toggle";
import GitHubStarsButton from "@/components/GitHubStarsButton";
import ProfileDropdown from "@/components/ProfileDropdown";
import CommandPalette from "@/components/command/CommandPalette";
import DashboardSidebar from "./DashboardSidebar";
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
  const pathname = usePathname() ?? "";
  const routeActive: ShellPage | null = PATH_TO_PAGE[pathname] ?? null;
  // Optimistic nav: set on click, cleared when route lands. Pill and
  // skeleton react instantly; actual page arrival depends on network/db.
  const [pending, setPending] = useState<ShellPage | null>(null);
  useEffect(() => { setPending(null); }, [pathname]);
  const active: ShellPage | null = pending ?? routeActive;

  // Lock body scroll while the mobile drawer is open.
  useEffect(() => {
    document.body.style.overflow = mobileOpen ? "hidden" : "";
    return () => {
      document.body.style.overflow = "";
    };
  }, [mobileOpen]);

  return (
    <div className="dark min-h-screen overflow-x-hidden bg-[#101010] text-white">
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
        onNavigate={setPending}
      />

      <div
        style={hovered ? EXPAND_TIMING : COLLAPSE_TIMING}
        className={cn(
          "flex min-h-screen flex-col transition-[margin]",
          hovered ? "md:ml-60" : "md:ml-[76px]"
        )}
      >
        <header className="sticky top-0 z-40 border-b border-white/10 bg-[#101010]/85 backdrop-blur-md">
          <div className="flex items-center gap-2 px-4 py-3 sm:px-6">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Open menu"
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-white/10 bg-transparent text-white/70 transition-colors duration-200 hover:bg-white/5 hover:text-white active:scale-[0.96] md:hidden"
            >
              <Menu01Icon className="h-5 w-5" />
            </button>

            <div className="hidden min-w-0 flex-1 sm:block">
              <CommandPalette />
            </div>
            <div className="min-w-0 flex-1 sm:hidden" />

            <ThemeToggle />
            <div className="hidden lg:block">
              <GitHubStarsButton />
            </div>
            {isClerkConfigured && <ProfileDropdown />}
          </div>
        </header>

        <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6 sm:py-8">
          {/* Content-only transition: keyed by pathname, so navigating
              fades + rises the new content in (~220ms) while the sidebar
              and topbar stay exactly where they are. */}
          {pending && pending !== routeActive ? (
            <div key={`pending-${pending}`}>
              {(PAGE_SKELETON[pending] ?? (() => <LegalSkeleton />))()}
            </div>
          ) : (
            <motion.div
              key={pathname}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.22, ease: "easeOut" }}
            >
              {children}
            </motion.div>
          )}
        </main>
      </div>
    </div>
  );
}
