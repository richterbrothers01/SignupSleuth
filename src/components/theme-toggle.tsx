"use client";

import { useEffect, useState } from "react";
import { Sun01Icon, Moon01Icon } from "hugeicons-react";

const STORAGE_KEY = "signupsleuth-theme";

/** Stored theme. "system" follows the device's prefers-color-scheme. */
export type Theme = "dark" | "light" | "system";

/** Event fired on window whenever the theme changes, so every toggle and
 *  dropdown on the page updates together. */
export const THEME_CHANGED_EVENT = "ss:theme-changed";

export function getStoredTheme(): Theme {
  if (typeof window === "undefined") return "dark";
  try {
    const stored = window.localStorage.getItem(STORAGE_KEY);
    if (stored === "light" || stored === "dark" || stored === "system") {
      return stored;
    }
    return "dark";
  } catch {
    return "dark";
  }
}

/** The theme actually applied to the page: "system" resolves to whatever
 *  the device currently prefers. */
export function resolveTheme(theme: Theme): "dark" | "light" {
  if (theme !== "system") return theme;
  if (typeof window === "undefined") return "dark";
  try {
    return window.matchMedia("(prefers-color-scheme: light)").matches
      ? "light"
      : "dark";
  } catch {
    return "dark";
  }
}

export function applyTheme(theme: Theme) {
  const next = resolveTheme(theme);
  const root = document.documentElement;
  const flip = () => root.setAttribute("data-theme", next);
  // Animated fade black -> white / white -> black, never a generic swap:
  // View Transition crossfades the whole screen where supported, otherwise
  // a short-lived class transitions every surface colour (see globals.css).
  // Same-theme applies and reduced-motion users flip instantly.
  let reducedMotion = false;
  try {
    reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  } catch {
    reducedMotion = false;
  }
  if (root.getAttribute("data-theme") !== next && !reducedMotion) {
    const doc = document as Document & {
      startViewTransition?: (update: () => void) => unknown;
    };
    if (typeof doc.startViewTransition === "function") {
      doc.startViewTransition(flip);
    } else {
      root.classList.add("theme-fading");
      flip();
      window.setTimeout(() => root.classList.remove("theme-fading"), 550);
    }
  } else {
    flip();
  }
  try {
    window.localStorage.setItem(STORAGE_KEY, theme);
  } catch {
    // Storage unavailable (private mode). Theme still applies for this visit.
  }
  try {
    window.dispatchEvent(new CustomEvent(THEME_CHANGED_EVENT));
  } catch {
    // Event dispatch is best-effort; the attribute is already set.
  }
}

/** Dark/light switch. Dark is the default. Choice persists in localStorage.
 *  When the stored theme is "system", the button flips to the opposite of
 *  whatever the system currently resolves to. */
export default function ThemeToggle({ className = "" }: { className?: string }) {
  const [theme, setTheme] = useState<Theme>("dark");
  const [effective, setEffective] = useState<"dark" | "light">("dark");

  useEffect(() => {
    const sync = () => {
      const stored = getStoredTheme();
      setTheme(stored);
      setEffective(resolveTheme(stored));
    };
    sync();
    window.addEventListener(THEME_CHANGED_EVENT, sync);
    window.addEventListener("storage", sync);
    const media = window.matchMedia("(prefers-color-scheme: light)");
    const onMedia = () => {
      if (getStoredTheme() === "system") sync();
    };
    media.addEventListener("change", onMedia);
    return () => {
      window.removeEventListener(THEME_CHANGED_EVENT, sync);
      window.removeEventListener("storage", sync);
      media.removeEventListener("change", onMedia);
    };
  }, []);

  const toggle = () => {
    const next: Theme = effective === "dark" ? "light" : "dark";
    setTheme(next);
    setEffective(next);
    applyTheme(next);
  };

  return (
    <button
      type="button"
      onClick={toggle}
      aria-label={effective === "dark" ? "Switch to light theme" : "Switch to dark theme"}
      title={effective === "dark" ? "Switch to light theme" : "Switch to dark theme"}
      className={`flex h-10 w-10 items-center justify-center border border-white/10 bg-transparent text-white/50 transition-colors duration-200 hover:bg-white/5 hover:text-white active:scale-[0.96] ${className}`}
    >
      {effective === "dark" ? (
        <Sun01Icon className="h-4 w-4" />
      ) : (
        <Moon01Icon className="h-4 w-4" />
      )}
    </button>
  );
}
