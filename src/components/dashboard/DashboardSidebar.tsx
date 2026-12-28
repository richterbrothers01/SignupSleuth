"use client";

import Link from "next/link";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { motion } from "framer-motion";
import {
  Analytics01Icon,
  ChartBarLineIcon,
  File01Icon,
  Folder01Icon,
  HeartAddIcon,
  Home01Icon,
  Rocket01Icon,
  Search01Icon,
  Settings01Icon,
  Shield01Icon,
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
  { key: "insights", label: "Insights", href: "/insights", icon: ChartBarLineIcon },
  { key: "groups", label: "Link Groups", href: "/groups", icon: Folder01Icon },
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
 * Fixed left sidebar for the app shell.
 *
 * Desktop: MINIMAL by default — icons-only, 76px wide. Hovering it
 * expands it fully to 240px; moving the mouse away collapses it back
 * with a bouncy spring. Mobile: hidden off-canvas until the topbar
 * hamburger opens it as a slide-over (unchanged — no hover on touch).
 *
 * The brand row links to the landing page (/?home=1) on purpose; the
 * "Home" nav item goes to the app home (/dashboard).
 *
 * Width animates between two FIXED numbers (76px ↔ 240px) driven by
 * hover state only. NEVER animate width to a measured width — that is
 * what made the region dropdown ratchet down to a 10px sliver on its
 * own (29 Nov 2026). Expand is smooth (~300ms, easeOut); collapse is
 * a springy overshoot (~500ms, back-ease) so the bar bounces and
 * settles into its minimal form.
 */
export default function DashboardSidebar({
  active,
  expanded,
  mobileOpen,
  onHoverChange,
  onCloseMobile,
  onNavigate,
}: {
  active: ShellPage | null;
  expanded: boolean;
  mobileOpen: boolean;
  onHoverChange: (hovered: boolean) => void;
  onCloseMobile: () => void;
  onNavigate?: (key: ShellPage) => void;
}) {
  // --- Glide pill: one pill behind the active item, measured, never shared-layout ---
  const navRef = useRef<HTMLElement | null>(null);
  const itemRefs = useRef(new Map<string, HTMLAnchorElement>());
  const iconRefs = useRef(new Map<string, HTMLSpanElement>());
  const [pill, setPill] = useState<{
    top: number;
    left: number;
    width: number;
    height: number;
  } | null>(null);

  const measurePill = useCallback(() => {
    const nav = navRef.current;
    if (!nav || !active) {
      setPill((prev) => (prev === null ? prev : null));
      return;
    }
    const navRect = nav.getBoundingClientRect();
    const scrollTop = nav.scrollTop;
    let next: { top: number; left: number; width: number; height: number } | null = null;
    if (!expanded) {
      // Collapsed (icons-only): an icon-sized pill, centred on the ACTIVE
      // ICON — measured from the icon itself, never from the row. It must
      // not reach the left edge of the bar and must not be wider than the
      // icon row (29 Nov 2026: the full-width pill sat shifted left of
      // the gear icon).
      const icon = iconRefs.current.get(active);
      if (icon) {
        const r = icon.getBoundingClientRect();
        const size = 44;
        next = {
          top: r.top - navRect.top + scrollTop + r.height / 2 - size / 2,
          left: r.left - navRect.left + r.width / 2 - size / 2,
          width: size,
          height: size,
        };
      }
    } else {
      // Expanded: the pill spans the full nav row, as before.
      const el = itemRefs.current.get(active);
      if (el) {
        const rect = el.getBoundingClientRect();
        next = {
          top: rect.top - navRect.top + scrollTop,
          left: rect.left - navRect.left,
          width: rect.width,
          height: rect.height,
        };
      }
    }
    setPill((prev) =>
      prev &&
      next &&
      prev.top === next.top &&
      prev.left === next.left &&
      prev.width === next.width &&
      prev.height === next.height
        ? prev
        : next
    );
  }, [active, expanded]);

  // Measure before first paint so the pill never flashes from the top.
  useLayoutEffect(() => {
    measurePill();
  }, [measurePill, expanded]);

  // Re-measure whenever layout can change: nav resize, active item or
  // icon resize, window resize, expand/collapse.
  useEffect(() => {
    const nav = navRef.current;
    if (!nav || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(() => measurePill());
    ro.observe(nav);
    const el = active ? itemRefs.current.get(active) : undefined;
    if (el) ro.observe(el);
    const icon = active ? iconRefs.current.get(active) : undefined;
    if (icon) ro.observe(icon);
    window.addEventListener("resize", measurePill);
    return () => {
      ro.disconnect();
      window.removeEventListener("resize", measurePill);
    };
  }, [active, measurePill]);

  // Labels never pop: they are always rendered and animate their
  // max-width + opacity with the bar, instead of mounting/unmounting.
  const labelClass = (extra?: string) =>
    cn(
      "min-w-0 flex-1 truncate transition-all duration-300 ease-out",
      expanded ? "max-w-[200px] opacity-100" : "max-w-0 opacity-0",
      extra
    );

  // Rows keep one layout in both states; only the horizontal padding
  // animates. Collapsed padding is px-4, not px-7: with the nav's px-3,
  // a 20px icon then sits at 12 + 16 = 28px from the bar edge, centred
  // in the 76px bar (28 + 10 = 38 = centre). px-7 put the icon 12px
  // right of centre, which is why the old pill looked shifted left.
  const rowClass = (isActive: boolean) =>
    cn(
      "group relative z-10 flex items-center gap-3 rounded-xl py-2.5 text-sm font-semibold transition-all duration-300 ease-out active:scale-[0.98]",
      expanded ? "px-3" : "px-4",
      isActive
        ? "text-primary"
        : "text-white/60 hover:bg-white/5 hover:text-white"
    );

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
          ref={(el) => {
            if (el) itemRefs.current.set(item.key, el);
            else itemRefs.current.delete(item.key);
          }}
          href={item.href}
          prefetch={true}
          onClick={(e) => {
            onCloseMobile();
            // Optimistic: move pill + show skeleton THIS click, no wait
            // for route/data. Modified clicks (new tab) skip it.
            if (!e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey && item.key !== active) {
              onNavigate?.(item.key as ShellPage);
            }
          }}
          title={item.label}
          aria-current={isActive ? "page" : undefined}
          className={rowClass(isActive)}
        >
          <span
            ref={(el) => {
              if (el) iconRefs.current.set(item.key, el);
              else iconRefs.current.delete(item.key);
            }}
            className="flex h-5 w-5 shrink-0 items-center justify-center"
          >
            <Icon className="h-5 w-5 shrink-0" />
          </span>
          <span className={labelClass()}>{item.label}</span>
        </Link>
      </motion.div>
    );
  };

  return (
    <aside
      aria-label="Dashboard navigation"
      onMouseEnter={() => onHoverChange(true)}
      onMouseLeave={() => onHoverChange(false)}
      style={{
        transitionDuration: expanded ? "300ms" : "500ms",
        transitionTimingFunction: expanded
          ? "cubic-bezier(0.22, 1, 0.36, 1)"
          : "cubic-bezier(0.34, 1.56, 0.64, 1)",
      }}
      className={cn(
        "fixed inset-y-0 left-0 z-50 flex w-60 flex-col overflow-hidden border-r border-white/10 bg-[#101010] transition-[width,transform]",
        expanded ? "md:w-60" : "md:w-[76px]",
        mobileOpen ? "translate-x-0" : "-translate-x-[105%] md:translate-x-0"
      )}
    >
      <div
        className={cn(
          "flex items-center gap-3 border-b border-white/10 py-4 transition-all duration-300 ease-out",
          expanded ? "px-4" : "px-[22px]"
        )}
      >
        <Link
          href="/?home=1"
          title="SignupSleuth — view the landing page"
          className="flex min-w-0 items-center gap-3"
        >
          <LogoMark />
          <span
            className={cn(
              "truncate font-mono text-sm font-bold tracking-widest uppercase transition-all duration-300 ease-out",
              expanded ? "max-w-[200px] opacity-100" : "max-w-0 opacity-0"
            )}
          >
            SignupSleuth
          </span>
        </Link>
      </div>

      <nav ref={navRef} className="relative flex-1 space-y-1 overflow-y-auto px-3 py-4">
        {/* The glide pill: one element, measured position, ~350ms
            power2.inOut. Collapsed it is a 44px square centred on the
            active icon; expanded it spans the full row. NO layoutId, NO
            layout="position", NO framer-motion layout prop anywhere in
            this sidebar — those shared-layout props caused the portfolio
            blank-pill bug. */}
        <motion.div
          aria-hidden
          className="pointer-events-none absolute top-0 left-0 z-0 rounded-xl bg-primary/15"
          initial={false}
          animate={{
            x: pill ? pill.left : 0,
            y: pill ? pill.top : 0,
            width: pill ? pill.width : 0,
            height: pill ? pill.height : 0,
            opacity: pill ? 1 : 0,
          }}
          transition={{ duration: 0.35, ease: [0.45, 0, 0.55, 1] }}
        />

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
              "flex w-full items-center gap-3 rounded-xl py-2.5 text-sm font-semibold text-white/60 transition-all duration-300 ease-out hover:bg-white/5 hover:text-white active:scale-[0.98]",
              expanded ? "px-3" : "px-4"
            )}
          >
            <Search01Icon className="h-5 w-5 shrink-0" />
            <span className={labelClass("text-left")}>Search</span>
            <kbd
              className={cn(
                "shrink-0 overflow-hidden rounded-md border border-white/10 bg-white/5 font-mono text-[10px] font-bold whitespace-nowrap text-white/40 transition-all duration-300 ease-out",
                expanded ? "max-w-[40px] px-1.5 py-0.5 opacity-100" : "max-w-0 border-0 px-0 py-0 opacity-0"
              )}
            >
              F
            </kbd>
          </button>
        </motion.div>

        <div className="pt-2">{MAIN_NAV.map((item, i) => renderItem(item, i + 1))}</div>

        <div className="pt-3">
          <p
            className={cn(
              "px-3 pb-1.5 font-mono text-[10px] font-bold tracking-widest whitespace-nowrap text-white/30 uppercase transition-opacity duration-300 ease-out",
              expanded ? "opacity-100" : "opacity-0"
            )}
          >
            Legal
          </p>
          {LEGAL_NAV.map((item, i) => renderItem(item, i + MAIN_NAV.length + 1))}
        </div>
      </nav>
    </aside>
  );
}
