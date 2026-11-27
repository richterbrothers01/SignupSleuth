"use client";

import { useEffect, useState } from "react";
import { Sun01Icon, Moon01Icon } from "hugeicons-react";

const STORAGE_KEY = "signupsleuth-theme";

export type Theme = "dark" | "light";

export function getStoredTheme(): Theme {
  if (typeof window === "undefined") return "dark";
  try {
    const stored = window.localStorage.getItem(STORAGE_KEY);
    return stored === "light" ? "light" : "dark";
  } catch {
    return "dark";
  }
}

export function applyTheme(theme: Theme) {
  document.documentElement.setAttribute("data-theme", theme);
  try {
    window.localStorage.setItem(STORAGE_KEY, theme);
  } catch {
    // Storage unavailable (private mode). Theme still applies for this visit.
  }
}

/** Dark/light switch. Dark is the default. Choice persists in localStorage. */
export default function ThemeToggle({ className = "" }: { className?: string }) {
  const [theme, setTheme] = useState<Theme>("dark");

  useEffect(() => {
    setTheme(getStoredTheme());
  }, []);

  const toggle = () => {
    const next: Theme = theme === "dark" ? "light" : "dark";
    setTheme(next);
    applyTheme(next);
  };

  return (
    <button
      type="button"
      onClick={toggle}
      aria-label={theme === "dark" ? "Switch to light theme" : "Switch to dark theme"}
      title={theme === "dark" ? "Switch to light theme" : "Switch to dark theme"}
      className={`flex h-10 w-10 items-center justify-center border border-white/10 bg-transparent text-white/50 transition-colors duration-200 hover:bg-white/5 hover:text-white active:scale-[0.96] ${className}`}
    >
      {theme === "dark" ? (
        <Sun01Icon className="h-4 w-4" />
      ) : (
        <Moon01Icon className="h-4 w-4" />
      )}
    </button>
  );
}
