// From Uiverse.io by LightAndy1 - https://uiverse.io/LightAndy1/tidy-pig-67
// MIT License, Copyright (c) LightAndy1 (LightAndy)
// Adapted: scoped ss-tidy-search classes in globals.css, green/grey
// palette, opens the command palette on focus/click like the F key.
"use client";

import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@clerk/nextjs";
import { requestLogout } from "@/components/LogoutWarning";
import { motion, AnimatePresence } from "motion/react";
import {
  Search,
  Home,
  Link2,
  BarChart3,
  Settings,
  CreditCard,
  Heart,
  LogOut,
  Sun,
  Moon,
  Monitor,
  FileText,
  LayoutDashboard,
  Plus,
} from "lucide-react";
import { GithubIcon } from "hugeicons-react";
import { applyTheme } from "@/components/theme-toggle";

/**
 * Command palette, restyled from the user's pasted command-search-base
 * (same layoutId morph + AnimatePresence animations, SignupSleuth dark +
 * lime styling). Opens with the F key ONLY (no Ctrl+K / Cmd+K / Ctrl+F),
 * from the profile dropdown, or from the dashboard topbar search trigger.
 * Clicking outside the palette or pressing Esc closes it.
 *
 * Other components open it by dispatching this event on window:
 *   window.dispatchEvent(new CustomEvent(COMMAND_OPEN_EVENT))
 *
 * Only mount inside a ClerkProvider: the actions use useAuth/useClerk.
 */

export const COMMAND_OPEN_EVENT = "ss:open-command";

/** Opens the palette from anywhere on the page (sidebar, profile menu). */
export function openCommandPalette() {
  try {
    window.dispatchEvent(new CustomEvent(COMMAND_OPEN_EVENT));
  } catch {
    // Dispatch is best-effort.
  }
}

const REPO_URL = "https://github.com/richterbrothers01/signupsleuth";

export interface CommandItem {
  id: string;
  title: string;
  section: "Suggestions" | "Settings" | "Help";
  icon: ReactNode;
  shortcut?: string;
  action: () => void;
}

const sharedTransition = {
  type: "tween" as const,
  ease: "easeOut" as const,
  duration: 0.15,
};

export default function CommandPalette({
  showTrigger = true,
}: {
  showTrigger?: boolean;
}) {
  const router = useRouter();
  const { isSignedIn } = useAuth();
  const [isOpen, setIsOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  // The palette panel itself (trigger mode or centered mode — only one
  // renders at a time). Clicks landing outside it close the palette.
  const panelRef = useRef<HTMLDivElement>(null);

  const items: CommandItem[] = useMemo(() => {
    const go = (href: string) => () => router.push(href);
    const list: CommandItem[] = [
      {
        id: "dashboard",
        title: "Go to dashboard",
        section: "Suggestions",
        icon: <LayoutDashboard size={16} />,
        action: go("/dashboard"),
      },
      {
        id: "create-link",
        title: "Create a link",
        section: "Suggestions",
        icon: <Plus size={16} />,
        action: go("/dashboard#create-link"),
      },
      {
        id: "all-links",
        title: "All links",
        section: "Suggestions",
        icon: <Link2 size={16} />,
        action: () =>
          router.push(
            window.innerWidth < 768 ? "/dashboard#your-links" : "/dashboard"
          ),
      },
      {
        id: "analytics",
        title: "Analytics",
        section: "Suggestions",
        icon: <BarChart3 size={16} />,
        action: go("/analytics"),
      },
      {
        id: "home",
        title: "Home (landing)",
        section: "Suggestions",
        icon: <Home size={16} />,
        action: go("/?home=1"),
      },
      {
        id: "github",
        title: "GitHub repo",
        section: "Suggestions",
        icon: <GithubIcon className="h-4 w-4" />,
        action: () => window.open(REPO_URL, "_blank", "noreferrer"),
      },
      {
        id: "settings",
        title: "Settings",
        section: "Settings",
        icon: <Settings size={16} />,
        action: go("/settings"),
      },
      {
        id: "subscribe",
        title: "Subscribe",
        section: "Settings",
        icon: <CreditCard size={16} />,
        action: go("/subscribe"),
      },
      {
        id: "donate",
        title: "Donate",
        section: "Settings",
        icon: <Heart size={16} />,
        action: go("/donate"),
      },
      {
        id: "theme-dark",
        title: "Theme: Dark",
        section: "Settings",
        icon: <Moon size={16} />,
        action: () => applyTheme("dark"),
      },
      {
        id: "theme-light",
        title: "Theme: Light",
        section: "Settings",
        icon: <Sun size={16} />,
        action: () => applyTheme("light"),
      },
      {
        id: "theme-system",
        title: "Theme: System",
        section: "Settings",
        icon: <Monitor size={16} />,
        action: () => applyTheme("system"),
      },
      {
        id: "privacy",
        title: "Privacy Policy",
        section: "Help",
        icon: <FileText size={16} />,
        action: go("/privacy"),
      },
      {
        id: "terms",
        title: "Terms and Conditions",
        section: "Help",
        icon: <FileText size={16} />,
        action: go("/terms"),
      },
    ];
    if (isSignedIn) {
      list.push({
        id: "sign-out",
        title: "Sign out",
        section: "Settings",
        icon: <LogOut size={16} />,
        action: () => {
          requestLogout();
        },
      });
    }
    return list;
  }, [isSignedIn, router]);

  useEffect(() => {
    if (isOpen) {
      const timeout = setTimeout(() => {
        inputRef.current?.focus();
      }, 100);
      return () => clearTimeout(timeout);
    }
  }, [isOpen]);

  useEffect(() => {
    const open = () => setIsOpen(true);
    window.addEventListener(COMMAND_OPEN_EVENT, open);
    return () => window.removeEventListener(COMMAND_OPEN_EVENT, open);
  }, []);

  useEffect(() => {
    const handleKeyDown = (e: globalThis.KeyboardEvent) => {
      // F is the ONLY keyboard shortcut that opens the palette. No
      // Ctrl+K / Cmd+K, no Ctrl+F. Do not fire while typing in a field.
      if (
        e.key.toLowerCase() === "f" &&
        !e.ctrlKey &&
        !e.metaKey &&
        !e.altKey &&
        !isOpen &&
        document.activeElement?.tagName !== "INPUT" &&
        document.activeElement?.tagName !== "TEXTAREA"
      ) {
        e.preventDefault();
        setIsOpen(true);
      }
      if (e.key === "Escape" && isOpen) {
        e.preventDefault();
        e.stopPropagation();
        setIsOpen(false);
      }
    };
    window.addEventListener("keydown", handleKeyDown, true);
    return () => window.removeEventListener("keydown", handleKeyDown, true);
  }, [isOpen]);

  // Clicking anywhere outside the palette panel closes it. The overlay
  // also closes on click, but this is what catches clicks that land on
  // the page around the panel (for example the topbar) instead of the
  // overlay itself.
  useEffect(() => {
    if (!isOpen) return;
    const onDown = (e: MouseEvent) => {
      if (panelRef.current && !panelRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, [isOpen]);

  const filteredItems = useMemo(() => {
    return items.filter((item) =>
      item.title.toLowerCase().includes(query.toLowerCase())
    );
  }, [query, items]);

  useEffect(() => {
    requestAnimationFrame(() => setActiveIndex(0));
  }, [query]);

  const sections = useMemo(() => {
    const groups: { [key: string]: CommandItem[] } = {};
    filteredItems.forEach((item) => {
      if (!groups[item.section]) groups[item.section] = [];
      groups[item.section].push(item);
    });
    return Object.entries(groups).map(([name, items]) => ({
      name,
      items,
    }));
  }, [filteredItems]);

  const close = () => setIsOpen(false);

  const handleKeyDown = (e: KeyboardEvent) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActiveIndex((prev) => (prev + 1) % filteredItems.length);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActiveIndex(
        (prev) => (prev - 1 + filteredItems.length) % filteredItems.length
      );
    } else if (e.key === "Enter") {
      const selectedItem = filteredItems[activeIndex];
      if (selectedItem) {
        selectedItem.action();
        setIsOpen(false);
      }
    }
  };

  const searchHeader = (
    <div className="flex items-center border-b border-white/10 px-4 py-3.5">
      <motion.div layoutId="search-icon" transition={sharedTransition}>
        <Search size={18} className="mr-3 text-white/40" strokeWidth={2.5} />
      </motion.div>
      <div className="relative flex flex-1 items-center">
        <input
          ref={inputRef}
          type="text"
          aria-label="Search commands"
          className="w-full bg-transparent text-base font-medium text-white outline-none md:text-[15px]"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={handleKeyDown}
        />
        {!query && (
          <motion.span
            layoutId="search-text"
            transition={sharedTransition}
            className="pointer-events-none absolute left-0 text-[15px] font-medium text-white/40"
          >
            Find...
          </motion.span>
        )}
      </div>
      <div className="ml-2 flex items-center gap-1.5">
        <motion.span
          layoutId="search-shortcut"
          transition={sharedTransition}
          className="rounded-lg border border-white/10 bg-white/5 p-0.5 px-1 text-[11px] font-bold text-white/50"
        >
          Esc
        </motion.span>
      </div>
    </div>
  );

  const resultsBody = (
    <div className="flex-1 overflow-y-auto p-1.5 md:max-h-[380px]">
      {filteredItems.length === 0 ? (
        <div className="py-12 text-center text-sm text-white/50">
          No results found for &quot;{query}&quot;
        </div>
      ) : (
        <div className="space-y-4 py-1">
          {sections.map((section) => (
            <div key={section.name} className="space-y-1">
              <h3 className="px-3 py-1 text-[11px] font-semibold tracking-wider text-white/40 uppercase">
                {section.name}
              </h3>
              <div className="space-y-0.5">
                {section.items.map((item) => {
                  const globalIndex = filteredItems.findIndex(
                    (fi) => fi.id === item.id
                  );
                  const isActive = globalIndex === activeIndex;
                  return (
                    <button
                      key={item.id}
                      className={`group flex w-full items-center justify-between rounded-lg px-3 py-2.5 text-left transition-colors duration-150 ${
                        isActive
                          ? "bg-primary text-[#101010]"
                          : "text-white/70 hover:bg-white/5 hover:text-white"
                      }`}
                      onMouseEnter={() => setActiveIndex(globalIndex)}
                      onClick={() => {
                        item.action();
                        setIsOpen(false);
                      }}
                    >
                      <div className="flex items-center gap-3">
                        <span
                          className={
                            isActive
                              ? "text-[#101010]"
                              : "text-white/40 group-hover:text-white"
                          }
                        >
                          {item.icon}
                        </span>
                        <span className="text-[14px] leading-none font-medium">
                          {item.title}
                        </span>
                      </div>
                      {item.shortcut && (
                        <kbd
                          className={`rounded-lg border px-1.5 py-0.5 text-[10px] font-bold ${
                            isActive
                              ? "border-[#101010]/20 bg-[#101010]/10 text-[#101010]"
                              : "border-transparent bg-transparent text-white/40 group-hover:text-white/60"
                          }`}
                        >
                          {item.shortcut}
                        </kbd>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );

  return (
    <>
      <AnimatePresence mode="popLayout">
        {isOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-40 bg-black/50 backdrop-blur-[2px]"
            onClick={close}
          />
        )}
      </AnimatePresence>

      {showTrigger ? (
        <div className="relative z-50 h-[45px] w-full max-w-[420px] md:h-10 md:max-w-[280px] md:w-64">
          <AnimatePresence mode="popLayout">
            {!isOpen ? (
              <>
              {/* Desktop trigger: original Find... + F, unchanged. */}
              <motion.button
                key="trigger-desktop"
                layoutId="command-palette"
                onClick={() => setIsOpen(true)}
                className="group absolute top-0 left-0 hidden h-10 w-full items-center gap-3 overflow-hidden rounded-lg border border-white/10 bg-white/5 px-4 py-2 text-white/60 shadow-sm transition-colors duration-200 hover:text-white md:flex"
                transition={sharedTransition}
              >
                <motion.div
                  layoutId="search-icon"
                  transition={sharedTransition}
                >
                  <Search size={16} className="opacity-40" />
                </motion.div>
                <motion.span
                  layoutId="search-text"
                  transition={sharedTransition}
                  className="pr-8 text-sm font-medium"
                >
                  Find...
                </motion.span>
                <motion.kbd
                  layoutId="search-shortcut"
                  transition={sharedTransition}
                  className="absolute right-2 rounded-lg border border-white/10 bg-white/5 px-2 py-0.5 text-[14px] font-bold text-white/50 group-hover:text-white"
                >
                  F
                </motion.kbd>
              </motion.button>
              {/* Phone trigger: Uiverse search bar. */}
              <motion.div
                key="trigger"
                transition={sharedTransition}
                className="ss-tidy-search-group absolute top-0 left-0 w-full md:hidden"
              >
                <svg viewBox="0 0 24 24" aria-hidden="true" className="ss-tidy-search-icon">
                  <g>
                    <path d="M21.53 20.47l-3.66-3.66C19.195 15.24 20 13.214 20 11c0-4.97-4.03-9-9-9s-9 4.03-9 9 4.03 9 9 9c2.215 0 4.24-.804 5.808-2.13l3.66 3.66c.147.146.34.22.53.22s.385-.073.53-.22c.295-.293.295-.767.002-1.06zM3.5 11c0-4.135 3.365-7.5 7.5-7.5s7.5 3.365 7.5 7.5-3.365 7.5-7.5 7.5-7.5-3.365-7.5-7.5z" />
                  </g>
                </svg>
                <input
                  id="query"
                  className="ss-tidy-search-input"
                  type="search"
                  placeholder="Search..."
                  name="searchbar"
                  aria-label="Search commands"
                  readOnly
                  onFocus={() => setIsOpen(true)}
                  onClick={() => setIsOpen(true)}
                />
              </motion.div>
              </>
            ) : (
              <motion.div
                ref={panelRef}
                layoutId="command-palette"
                transition={sharedTransition}
                className="absolute -top-2 -left-2 z-50 flex h-80 w-72 flex-col overflow-hidden rounded-2xl border border-white/10 bg-[#171717] shadow-[0_32px_64px_-15px_rgba(0,0,0,0.6)] sm:w-80 md:w-[400px] max-md:fixed max-md:inset-x-4 max-md:top-20 max-md:w-auto"
                onClick={(e) => e.stopPropagation()}
              >
                {searchHeader}
                {resultsBody}
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      ) : (
        <AnimatePresence>
          {isOpen && (
            <motion.div
              ref={panelRef}
              initial={{ opacity: 0, y: -8, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -8, scale: 0.98 }}
              transition={{ duration: 0.15, ease: "easeOut" }}
              className="fixed inset-x-4 top-20 z-50 mx-auto flex h-80 w-auto max-w-[400px] flex-col overflow-hidden rounded-2xl border border-white/10 bg-[#171717] shadow-[0_32px_64px_-15px_rgba(0,0,0,0.6)]"
              onClick={(e) => e.stopPropagation()}
            >
              {searchHeader}
              {resultsBody}
            </motion.div>
          )}
        </AnimatePresence>
      )}
    </>
  );
}
