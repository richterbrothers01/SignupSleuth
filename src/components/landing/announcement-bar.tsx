"use client";

import { useEffect, useState } from "react";
import { Cancel01Icon } from "hugeicons-react";

const STORAGE_KEY = "signupsleuth-announcement-dismissed";

/** Dismissible announcement bar, rendered at the top of the fixed header. */
export default function AnnouncementBar() {
  const [dismissed, setDismissed] = useState(true);

  useEffect(() => {
    try {
      setDismissed(window.localStorage.getItem(STORAGE_KEY) === "1");
    } catch {
      setDismissed(false);
    }
  }, []);

  if (dismissed) return null;

  const dismiss = () => {
    try {
      window.localStorage.setItem(STORAGE_KEY, "1");
    } catch {
      // Storage unavailable. Dismissal still applies for this visit.
    }
    setDismissed(true);
  };

  return (
    <div className="relative flex items-center justify-center bg-primary px-10 py-2 text-[#101010]">
      <p className="font-mono text-[11px] font-bold tracking-widest uppercase">
        Free for 15 links, no card required
      </p>
      <button
        type="button"
        onClick={dismiss}
        aria-label="Dismiss announcement"
        className="absolute right-3 flex h-6 w-6 items-center justify-center text-[#101010]/70 transition-colors duration-200 hover:text-[#101010] active:scale-[0.94]"
      >
        <Cancel01Icon className="h-4 w-4" />
      </button>
    </div>
  );
}
