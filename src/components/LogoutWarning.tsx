"use client";

import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { useClerk } from "@clerk/nextjs";

/**
 * Logout warning toast (27 Dec 2026): clicking Log out / Sign out
 * anywhere (settings, profile menu, navbar, command palette) shows
 * this warning first instead of signing out instantly. Confirming
 * signs out to "/"; cancelling (button, Escape, or the close cross)
 * stays signed in.
 */
export const LOGOUT_WARNING_EVENT = "signupsleuth:logout-warning";

export function requestLogout() {
  try {
    window.dispatchEvent(new CustomEvent(LOGOUT_WARNING_EVENT));
  } catch {
    // No window (SSR) — nothing to warn about.
  }
}

export default function LogoutWarning() {
  const { signOut } = useClerk();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const onRequest = () => setOpen(true);
    window.addEventListener(LOGOUT_WARNING_EVENT, onRequest);
    return () => window.removeEventListener(LOGOUT_WARNING_EVENT, onRequest);
  }, []);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !busy) setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, busy]);

  const confirm = async () => {
    setBusy(true);
    // Dismiss first: Clerk sign-out navigates client-side and this
    // toast lives in the root layout, so leaving it open kept it
    // floating over the landing page after logout.
    setOpen(false);
    try {
      await signOut({ redirectUrl: "/" });
    } catch {
      setBusy(false);
    }
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          role="alertdialog"
          aria-label="Log out warning"
          aria-describedby="logout-warning-text"
          initial={{ opacity: 0, y: 24, scale: 0.95 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 16, scale: 0.96 }}
          transition={{ type: "spring", stiffness: 420, damping: 26, mass: 0.8 }}
          className="fixed right-4 bottom-4 left-4 z-[100] mx-auto w-auto max-w-sm rounded-2xl border border-primary/40 bg-[#101510] p-4 shadow-[0_24px_60px_-16px_rgba(0,0,0,0.9)] sm:right-6 sm:bottom-6 sm:left-auto sm:mx-0 sm:w-80"
        >
          <div className="flex items-start gap-3">
            <span
              aria-hidden="true"
              className="grid h-9 w-9 shrink-0 place-items-center rounded-full border border-primary/40 bg-primary/15 text-base font-black text-primary"
            >
              !
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-bold text-white">Log out?</p>
              <p
                id="logout-warning-text"
                className="mt-0.5 text-xs leading-relaxed text-white/55"
              >
                You will be signed out on this device and will need to sign
                in again to see your links and signups.
              </p>
            </div>
            <button
              type="button"
              aria-label="Stay signed in"
              disabled={busy}
              onClick={() => setOpen(false)}
              className="shrink-0 rounded-md px-1.5 text-sm text-white/40 transition-colors hover:text-white disabled:opacity-40"
            >
              ✕
            </button>
          </div>
          <div className="mt-4 flex gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={() => setOpen(false)}
              className="flex-1 rounded-lg border border-white/15 bg-white/5 px-4 py-2.5 font-mono text-[11px] font-bold tracking-widest text-white uppercase transition-all duration-150 hover:border-white/30 active:scale-[0.97] disabled:opacity-40"
            >
              Stay signed in
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={confirm}
              className="flex-1 rounded-lg bg-primary px-4 py-2.5 font-mono text-[11px] font-bold tracking-widest text-[#101010] uppercase transition-all duration-150 hover:brightness-110 active:scale-[0.97] disabled:opacity-40"
            >
              {busy ? "Logging out..." : "Log out"}
            </button>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
