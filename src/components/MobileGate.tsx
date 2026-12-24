"use client";

import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import LogoMark from "@/components/landing/logo";

const DISMISSED_KEY = "ss-mobile-gate-dismissed";

/**
 * Full-screen notice on phones: SignupSleuth is made for desktop right
 * now. Detection is CSS-based (`md:hidden` on the overlay) so it applies
 * immediately with no JavaScript viewport check and no flash — the
 * overlay never appears at 768px and above, and desktop rendering is
 * untouched.
 *
 * "Continue to the site anyway" hides it for the rest of the visit
 * (sessionStorage), so nobody — including the owner — is locked out of
 * the site on a phone. The dismissal is read in an effect so server
 * rendering never mismatches the client.
 */
export default function MobileGate() {
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    try {
      if (window.sessionStorage.getItem(DISMISSED_KEY) === "1") {
        setDismissed(true);
      }
    } catch {
      // Storage unavailable; the notice just stays.
    }
  }, []);

  if (dismissed) return null;

  const dismiss = () => {
    try {
      window.sessionStorage.setItem(DISMISSED_KEY, "1");
    } catch {
      // Storage unavailable; still hide it for this visit.
    }
    setDismissed(true);
  };

  return (
    <div
      role="dialog"
      aria-label="Mobile support not ready yet"
      data-nosnippet
      className="fixed inset-0 z-[100] flex flex-col items-center justify-center bg-[#101010] px-6 text-center md:hidden"
    >
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.25, ease: "easeOut" }}
        className="flex flex-col items-center gap-4"
      >
        <LogoMark className="h-12 w-12" />
        {/* Not an h1: this overlay sits on every page, and a second h1
            would compete with the page's real heading for crawlers. */}
        <p className="font-mono text-lg font-bold tracking-widest text-white uppercase">
          Still in production for mobile devices
        </p>
        <p className="max-w-xs text-sm leading-relaxed text-white/50">
          SignupSleuth is made for desktop right now. Mobile support is
          coming.
        </p>
        <button
          type="button"
          onClick={dismiss}
          className="mt-2 font-mono text-xs font-bold tracking-widest text-primary uppercase underline decoration-primary/60 underline-offset-4 transition-colors duration-200 hover:text-white"
        >
          Continue to the site anyway
        </button>
      </motion.div>
    </div>
  );
}
