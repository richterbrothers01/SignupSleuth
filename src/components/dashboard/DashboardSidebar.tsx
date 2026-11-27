"use client";

import Link from "next/link";
import { motion } from "framer-motion";
import {
  Analytics01Icon,
  File01Icon,
  HeartAddIcon,
  Home01Icon,
  Rocket01Icon,
  Search01Icon,
  Settings01Icon,
  Shield01Icon,
  SidebarLeft01Icon,
} from "hugeicons-react";
import type { ComponentType } from "react";
import { cn } from "@/lib/utils";
import LogoMark from "@/components/landing/logo";
import { openCommandPalette } from "@/components/command/CommandPalette";
import type { ShellPage } from "./DashboardShell";

type IconComponent = ComponentType<{ className?: string }>;

interface NavEntry {
  key: ShellPage | "privacy" | "terms";
  label: string;
  href: string;
  icon: IconComponent;
}

const MAIN_NAV: NavEntry[] = [
  { key: "home", label: "Home", href: "/dashboard", icon: Home01Icon },
  { key: "analytics", label: "Analytics", href: "/analytics", icon: Analytics01Icon },
  { key: "subscribe", label: "Subscribe", href: "/subscribe", icon: Rocket01Icon },
  { key: "donate", label: "Donate", href: "/donate", icon: HeartAddIcon },
  // Settings is the downmost main-nav item, under Donate — not in legal.
  { key: "settings", label: "Settings", href: "/settings", icon: Settings01Icon },
];

const LEGAL_NAV: NavEntry[] = [
  { key: "privacy", label: "Privacy Policy", href: "/privacy", icon: Shield01Icon },
  { key: "terms", label: "Terms and Conditions", href: "/terms", icon: File01Icon },
];

/**
 * Fixed left sidebar for the app shell. Desktop: expanded (240px) or
 * collapsed to icons-only (76px), persisted by the shell. Mobile: hidden
 * off-canvas until the topbar hamburger opens it as a slide-over.
 *
 * The brand row links to the landing page (/?home=1) on purpose; the
 * "Home" nav item goes to the app home (/dashboard).
 */
export default function DashboardSidebar({
  active,
  collapsed,
  mobileOpen,
  onToggleCollapse,
  onCloseMobile,
}: {
  active: ShellPage;
  collapsed: boolean;
  mobileOpen: boolean;
  onToggleCollapse: () => void;
  onCloseMobile: () => void;
}) {
  const renderItem = (item: NavEntry, index: number) => {
    const isActive = item.key === active;
    const Icon = item.icon;
    return (
      <motion.div
        key={item.key}
        initial={{ opacity: 0, x: -8 }}
        animate={{ opacity: 1, x: 0 }}
        transition={{ duration: 0.25, delay: Math.min(index * 0.04, 0.2), ease: "easeOut" }}
      >
        <Link
          href={item.href}
          onClick={onCloseMobile}
          title={item.label}
          aria-current={isActive ? "page" : undefined}
          className={cn(
            "group flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold transition-all duration-200 active:scale-[0.98]",
            collapsed && "justify-center px-0",
            isActive
              ? "bg-primary/15 text-primary"
              : "text-white/60 hover:bg-white/5 hover:text-white"
          )}
        >
          <Icon className="h-5 w-5 shrink-0" />
          {!collapsed && (
            <>
              <span className="min-w-0 flex-1 truncate">{item.label}</span>
              {isActive && (
                <span aria-hidden className="h-2 w-2 shrink-0 rounded-full bg-primary" />
              )}
            </>
          )}
        </Link>
      </motion.div>
    );
  };

  return (
    <aside
      aria-label="Dashboard navigation"
      className={cn(
        "fixed inset-y-0 left-0 z-50 flex flex-col border-r border-white/10 bg-[#101010] transition-all duration-300 ease-out",
        collapsed ? "w-60 md:w-[76px]" : "w-60",
        mobileOpen ? "translate-x-0" : "-translate-x-[105%] md:translate-x-0"
      )}
    >
      <div
        className={cn(
          "flex items-center gap-3 border-b border-white/10 px-4 py-4",
          collapsed && "justify-center px-0"
        )}
      >
        <Link
          href="/?home=1"
          title="SignupSleuth — view the landing page"
          className="flex min-w-0 items-center gap-3"
        >
          <LogoMark />
          {!collapsed && (
            <span className="truncate font-mono text-sm font-bold tracking-widest uppercase">
              SignupSleuth
            </span>
          )}
        </Link>
      </div>

      <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4">
        <motion.div
          initial={{ opacity: 0, x: -8 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 0.25, ease: "easeOut" }}
        >
          <button
            type="button"
            onClick={() => {
              onCloseMobile();
              openCommandPalette();
            }}
            title="Search (F)"
            className={cn(
              "flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold text-white/60 transition-all duration-200 hover:bg-white/5 hover:text-white active:scale-[0.98]",
              collapsed && "justify-center px-0"
            )}
          >
            <Search01Icon className="h-5 w-5 shrink-0" />
            {!collapsed && (
              <>
                <span className="min-w-0 flex-1 truncate text-left">Search</span>
                <kbd className="rounded-md border border-white/10 bg-white/5 px-1.5 py-0.5 font-mono text-[10px] font-bold text-white/40">
                  F
                </kbd>
              </>
            )}
          </button>
        </motion.div>

        <div className="pt-2">{MAIN_NAV.map((item, i) => renderItem(item, i + 1))}</div>

        <div className="pt-3">
          {!collapsed && (
            <p className="px-3 pb-1.5 font-mono text-[10px] font-bold tracking-widest text-white/30 uppercase">
              Legal
            </p>
          )}
          {collapsed && <div className="mx-2 mb-2 border-t border-white/10" />}
          {LEGAL_NAV.map((item, i) => renderItem(item, i + MAIN_NAV.length + 1))}
        </div>
      </nav>

      <div className="border-t border-white/10 p-3">
        <button
          type="button"
          onClick={onToggleCollapse}
          title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          aria-expanded={!collapsed}
          className={cn(
            "flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold text-white/60 transition-all duration-200 hover:bg-white/5 hover:text-white active:scale-[0.98]",
            collapsed && "justify-center px-0"
          )}
        >
          <SidebarLeft01Icon className="h-5 w-5 shrink-0" />
          {!collapsed && <span className="min-w-0 flex-1 truncate text-left">Collapse</span>}
        </button>
      </div>
    </aside>
  );
}
