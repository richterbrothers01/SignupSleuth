"use client";

import { useEffect, useState } from "react";
import Link from "next/link";

const STORAGE_KEY = "signupsleuth-cookie-choice";

/** Bottom cookie bar. Shows once, until the visitor accepts or declines. */
export default function CookieBanner() {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    try {
      if (!window.localStorage.getItem(STORAGE_KEY)) {
        setVisible(true);
      }
    } catch {
      setVisible(true);
    }
  }, []);

  const choose = (choice: "accepted" | "declined") => {
    try {
      window.localStorage.setItem(STORAGE_KEY, choice);
    } catch {
      // Storage unavailable. Hiding the bar still applies for this visit.
    }
    setVisible(false);
  };

  if (!visible) return null;

  return (
    <div
      role="region"
      aria-label="Cookie notice"
      className="fixed inset-x-0 bottom-0 z-[60] animate-fade-in-up border-t border-white/10 bg-black/80 text-white backdrop-blur-md"
    >
      <div className="mx-auto flex w-full max-w-5xl flex-row items-center justify-between gap-3 px-3 py-2 sm:gap-4 sm:px-4 sm:py-3 md:px-8">
        <p className="max-w-2xl font-mono text-[11px] leading-snug text-white/70 sm:text-xs sm:leading-relaxed">
          We use cookies to remember your sign-in and theme, and to count
          signups by post. Read the short note in our{" "}
          <Link
            href="/privacy#cookies"
            className="font-bold text-white underline decoration-white/40 underline-offset-4 transition-colors hover:text-primary"
          >
            privacy policy
          </Link>
          .
        </p>
        <div className="flex shrink-0 gap-2 sm:gap-3">
          <button
            type="button"
            onClick={() => choose("declined")}
            className="border border-white/10 px-3 py-1.5 sm:px-5 sm:py-2.5 font-mono text-xs font-bold tracking-widest text-white/80 uppercase transition-colors duration-200 hover:bg-white/5 hover:text-white active:scale-[0.97]"
          >
            Decline
          </button>
          <button
            type="button"
            onClick={() => choose("accepted")}
            className="bg-primary px-3 py-1.5 sm:px-5 sm:py-2.5 font-mono text-xs font-bold tracking-widest text-[#101010] uppercase transition-colors duration-200 hover:bg-primary/90 active:scale-[0.97]"
          >
            Accept
          </button>
        </div>
      </div>
    </div>
  );
}
