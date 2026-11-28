"use client";

import { useCallback, useEffect, useState, type ReactNode } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Menu01Icon } from "hugeicons-react";
import { cn } from "@/lib/utils";
import { isClerkConfigured } from "@/lib/clerk";
import ThemeToggle from "@/components/theme-toggle";
import GitHubStarsButton from "@/components/GitHubStarsButton";
import ProfileDropdown from "@/components/ProfileDropdown";
import CommandPalette from "@/components/command/CommandPalette";
import DashboardSidebar from "./DashboardSidebar";

export type ShellPage =
  | "home"
  | "analytics"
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

const COLLAPSED_KEY = "signupsleuth-sidebar-collapsed";

/**
 * Shared app shell for /dashboard, /analytics, /settings, /subscribe and
 * /donate: fixed left sidebar (collapsible on desktop, slide-over on
 * mobile) + a slim topbar with the command search, theme toggle, GitHub
 * stars button and profile menu.
 */
export default function DashboardShell({
  active,
  children,
}: {
  active: ShellPage;
  children: ReactNode;
}) {
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    try {
      setCollapsed(window.localStorage.getItem(COLLAPSED_KEY) === "1");
    } catch {
      // Storage unavailable; start expanded.
    }
  }, []);

  const toggleCollapse = useCallback(() => {
    setCollapsed((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(COLLAPSED_KEY, next ? "1" : "0");
      } catch {
        // Persistence is best-effort.
      }
      return next;
    });
  }, []);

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
        collapsed={collapsed}
        mobileOpen={mobileOpen}
        onToggleCollapse={toggleCollapse}
        onCloseMobile={() => setMobileOpen(false)}
      />

      <div
        className={cn(
          "flex min-h-screen flex-col transition-[margin] duration-300 ease-out",
          collapsed ? "md:ml-[76px]" : "md:ml-60"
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
          {children}
        </main>
      </div>
    </div>
  );
}
