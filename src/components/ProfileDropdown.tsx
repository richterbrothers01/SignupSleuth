"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import { useUser } from "@clerk/nextjs";
import { requestLogout } from "@/components/LogoutWarning";
import { cn } from "@/lib/utils";
import {
  applyTheme,
  getStoredTheme,
  resolveTheme,
  THEME_CHANGED_EVENT,
  type Theme,
} from "@/components/theme-toggle";
import { openCommandPalette } from "@/components/command/CommandPalette";

const THEME_OPTIONS: { value: Theme; label: string }[] = [
  { value: "system", label: "System" },
  { value: "dark", label: "Dark" },
  { value: "light", label: "Light" },
];

/**
 * Profile avatar + dropdown, Supabase-style. Used by the landing navbar
 * and the dashboard topbar. Menu: user email, All links, Command Menu
 * (F, desktop only), Theme (System / Dark / Light), Sign out. There is no
 * "Account Preferences" item on purpose.
 *
 * Only render when Clerk is configured: the hook below must always run
 * inside a ClerkProvider.
 */
export default function ProfileDropdown() {
  const { user, isLoaded } = useUser();
  const [open, setOpen] = useState(false);
  const [theme, setTheme] = useState<Theme>("dark");
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const sync = () => setTheme(getStoredTheme());
    sync();
    window.addEventListener(THEME_CHANGED_EVENT, sync);
    return () => window.removeEventListener(THEME_CHANGED_EVENT, sync);
  }, []);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open ]);

  if (!isLoaded || !user) return null;

  const email = user.primaryEmailAddress?.emailAddress ?? "";
  const displayName =
    user.firstName ?? user.username ?? email.split("@")[0] ?? "You";
  const initial = (displayName.trim()[0] ?? "?").toUpperCase();

  const pickTheme = (value: Theme) => {
    setTheme(value);
    applyTheme(value);
  };

  const menuItem =
    "flex w-full items-center justify-between gap-3 rounded-lg px-3 py-2.5 text-left text-sm text-white/80 transition-colors duration-200 hover:bg-white/5 hover:text-white";

  return (
    <div ref={ref} className="relative shrink-0">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-label="Account menu"
        aria-expanded={open}
        title={email || displayName}
        className="flex h-10 w-10 items-center justify-center rounded-full border border-primary/50 bg-primary/15 font-mono text-sm font-bold text-primary transition-all duration-200 hover:bg-primary/25 active:scale-[0.96]"
      >
        {initial}
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: -6, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -6, scale: 0.98 }}
            transition={{ duration: 0.15, ease: "easeOut" }}
            className="absolute right-0 top-full z-50 mt-2 w-72 overflow-hidden rounded-xl border border-white/10 bg-[#171717] shadow-[0_24px_48px_-12px_rgba(0,0,0,0.6)]"
          >
            <div className="border-b border-white/10 px-4 py-3">
              <p className="truncate text-sm font-bold text-white">
                {displayName}
              </p>
              {email && (
                <p className="mt-0.5 truncate font-mono text-xs text-white/50">
                  {email}
                </p>
              )}
            </div>

            <div className="p-1.5">
              <Link
                href="/dashboard"
                onClick={() => setOpen(false)}
                className={`${menuItem} max-md:hidden`}
              >
                All links
                <span className="font-mono text-[10px] text-white/40">⌘ L</span>
              </Link>
              <Link
                href="/dashboard#your-links"
                onClick={() => setOpen(false)}
                className={`${menuItem} md:hidden`}
              >
                All links
              </Link>
              <button
                type="button"
                onClick={() => {
                  setOpen(false);
                  openCommandPalette();
                }}
                className={`${menuItem} max-md:hidden`}
              >
                Command Menu
                <kbd className="rounded-md border border-white/10 bg-white/5 px-1.5 py-0.5 font-mono text-[10px] font-bold text-white/50">
                  F
                </kbd>
              </button>
            </div>

            <div className="border-t border-white/10 p-1.5">
              <p className="px-3 pt-1.5 pb-1 font-mono text-[10px] font-bold tracking-widest text-white/40 uppercase">
                Theme
              </p>
              {THEME_OPTIONS.map((option) => (
                <button
                  key={option.value}
                  type="button"
                  onClick={() => pickTheme(option.value)}
                  aria-pressed={theme === option.value}
                  className={menuItem}
                >
                  <span className="flex items-center gap-2.5">
                    {option.label}
                    {option.value === "system" && (
                      <span className="font-mono text-[10px] text-white/40">
                        ({resolveTheme("system")})
                      </span>
                    )}
                  </span>
                  {theme === option.value && (
                    <span aria-hidden className="font-bold text-primary">
                      ✓
                    </span>
                  )}
                </button>
              ))}
            </div>

            <div className="border-t border-white/10 p-1.5">
              <button type="button" onClick={requestLogout} className={cn(menuItem, "text-red-300 hover:text-red-200")}>
                  Sign out
                </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
