"use client";

/**
 * Reusable, non-blocking first-time feature hint banner (30 Dec 2026).
 *
 * - Anchored at the top safe area, centered, max-w-md, z-50. The
 *   wrapper is pointer-events-none so clicks pass through underneath;
 *   only the card itself takes pointer events. It never covers the
 *   bottom navigation and stays compact under the header.
 * - Shows once per hintKey, ever: dismissal persists in localStorage
 *   under `app_hint_seen:<hintKey>`. resetFirstTimeHints() clears it
 *   for testing.
 * - Only one hint on screen at a time: hints queue FIFO through the
 *   shared queue in lib/first-time-hint, overlapping hints wait.
 * - Auto-dismisses after 6s, pausing on hover/touch/focus. "Got it"
 *   and swipe-up dismiss instantly — the UI reacts on the tap, no
 *   server round-trip is involved at all.
 * - Slide-down + fade (~220ms, transform/opacity only), slide-up
 *   exit, prefers-reduced-motion respected.
 */

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { createPortal } from "react-dom";
import {
  activeHint,
  dequeueHint,
  enqueueHint,
  hintSeenKey,
  HINT_SEEN_PREFIX,
  subscribeHints,
} from "@/lib/first-time-hint";

const AUTO_DISMISS_MS = 6_000;

function hasSeen(hintKey: string): boolean {
  try {
    return window.localStorage.getItem(hintSeenKey(hintKey)) === "1";
  } catch {
    return false;
  }
}

function markSeen(hintKey: string) {
  try {
    window.localStorage.setItem(hintSeenKey(hintKey), "1");
  } catch {
    // Storage unavailable: the hint simply may show again next visit.
  }
}

/** Testing helper: forget one hint, or every hint when no key given. */
export function resetFirstTimeHints(hintKey?: string) {
  try {
    if (hintKey) {
      window.localStorage.removeItem(hintSeenKey(hintKey));
      return;
    }
    const keys: string[] = [];
    for (let i = 0; i < window.localStorage.length; i++) {
      const k = window.localStorage.key(i);
      if (k?.startsWith(HINT_SEEN_PREFIX)) keys.push(k);
    }
    keys.forEach((k) => window.localStorage.removeItem(k));
  } catch {
    // Nothing to reset if storage is unavailable.
  }
}

export interface UseFirstTimeHint {
  /** True when this hint is unseen, triggered, and front of the queue. */
  visible: boolean;
  /** Dismiss instantly and persist "seen" so it never repeats. */
  dismiss: () => void;
  /** Forget this hint (testing): it can trigger again. */
  reset: () => void;
}

/**
 * Queue + persistence for one hint. `when` is the trigger: the hint
 * joins the queue the first time `when` is true and it is unseen.
 */
export function useFirstTimeHint(
  hintKey: string,
  when: boolean = true
): UseFirstTimeHint {
  const [dismissed, setDismissed] = useState(false);
  const active = useSyncExternalStore(
    subscribeHints,
    activeHint,
    () => null
  );

  useEffect(() => {
    if (!when || dismissed || hasSeen(hintKey)) return;
    enqueueHint(hintKey);
    return () => dequeueHint(hintKey);
  }, [hintKey, when, dismissed]);

  const dismiss = useCallback(() => {
    // Instant UI reaction first; persistence is local and sync.
    setDismissed(true);
    markSeen(hintKey);
    dequeueHint(hintKey);
  }, [hintKey]);

  const reset = useCallback(() => {
    resetFirstTimeHints(hintKey);
    setDismissed(false);
  }, [hintKey]);

  return {
    visible: when && !dismissed && active === hintKey,
    dismiss,
    reset,
  };
}

export interface FirstTimeHintProps {
  hintKey: string;
  title: string;
  description: string;
  /** Trigger: render/queue only while true. Defaults to true. */
  when?: boolean;
  /** Small badge/icon shown before the headline. */
  icon?: ReactNode;
  /** Auto-dismiss delay; 0 disables auto-dismiss. Default 6000. */
  autoDismissMs?: number;
}

export default function FirstTimeHint({
  hintKey,
  title,
  description,
  when = true,
  icon,
  autoDismissMs = AUTO_DISMISS_MS,
}: FirstTimeHintProps) {
  const { visible, dismiss } = useFirstTimeHint(hintKey, when);
  const reduceMotion = useReducedMotion();
  const [paused, setPaused] = useState(false);
  const touchStartY = useRef<number | null>(null);
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  // Auto-dismiss, paused while the user is interacting with the card.
  useEffect(() => {
    if (!visible || paused || autoDismissMs <= 0) return;
    const timer = window.setTimeout(dismiss, autoDismissMs);
    return () => window.clearTimeout(timer);
  }, [visible, paused, autoDismissMs, dismiss]);

  const slide = reduceMotion ? 0 : -16;

  if (!mounted) return null;
  // Portal to <body>: a transformed ancestor (page transition) would
  // otherwise make `fixed` anchor to that ancestor, dropping the
  // banner toward the bottom of the page instead of the viewport top.
  return createPortal(
    <div
      className="pointer-events-none fixed inset-x-0 top-0 z-50 flex justify-center px-4"
      style={{ top: "calc(env(safe-area-inset-top) + 12px)" }}
      aria-live="polite"
    >
      <AnimatePresence>
        {visible && (
          <motion.div
            key={hintKey}
            role="status"
            initial={{ opacity: 0, y: slide }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: slide }}
            transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
            className="pointer-events-auto w-full max-w-md rounded-2xl border border-white/12 bg-[#141814]/92 shadow-[0_16px_40px_rgba(0,0,0,0.45)] backdrop-blur-xl"
            onMouseEnter={() => setPaused(true)}
            onMouseLeave={() => setPaused(false)}
            onFocus={() => setPaused(true)}
            onBlur={() => setPaused(false)}
            onTouchStart={(e) => {
              setPaused(true);
              touchStartY.current = e.touches[0]?.clientY ?? null;
            }}
            onTouchEnd={(e) => {
              setPaused(false);
              const start = touchStartY.current;
              const end = e.changedTouches[0]?.clientY;
              touchStartY.current = null;
              // Swipe up dismisses.
              if (start !== null && end !== undefined && start - end > 36) {
                dismiss();
              }
            }}
          >
            <div className="flex items-start gap-3 px-4 py-3.5">
              <span
                aria-hidden="true"
                className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-full border border-primary/40 bg-primary/12 text-sm font-bold text-primary"
              >
                {icon ?? "✦"}
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-bold tracking-tight text-white">
                  {title}
                </p>
                <p className="mt-0.5 text-[13px] leading-snug text-white/60">
                  {description}
                </p>
              </div>
              <button
                type="button"
                onClick={dismiss}
                className="shrink-0 rounded-full bg-primary px-3.5 py-1.5 text-[13px] font-bold text-[#101010] transition-transform duration-100 hover:bg-primary/90 active:scale-95"
              >
                Got it
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>,
    document.body
  );
}
