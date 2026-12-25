"use client";

import { useEffect, useRef } from "react";

/**
 * Un-sticks a busy/loading button.
 *
 * The bug: tap "Sign in" (or Google), leave the menu/flow, come back —
 * the button still says "Signing in..." and stays disabled, because the
 * page was restored from the browser cache or the original request
 * never settled in this tab.
 *
 * Fix: whenever the page becomes visible/focused again (pageshow,
 * focus, visibilitychange) and busy has been on for more than a second,
 * reset it. A hard 30s ceiling also resets a request that hangs
 * forever while the user stays on the page. The in-flight request is
 * not cancelled; if it later succeeds, the form's own alive checks
 * decide whether to navigate.
 */
export function useStuckBusyReset(
  busy: boolean,
  reset: () => void,
  ceilingMs = 30_000
) {
  const busySinceRef = useRef<number | null>(null);
  const resetRef = useRef(reset);
  useEffect(() => {
    resetRef.current = reset;
  }, [reset]);

  useEffect(() => {
    if (!busy) {
      busySinceRef.current = null;
      return;
    }
    if (busySinceRef.current === null) busySinceRef.current = Date.now();

    const maybeReset = () => {
      const since = busySinceRef.current;
      if (since !== null && Date.now() - since > 1_000) {
        busySinceRef.current = null;
        resetRef.current();
      }
    };
    const onVisibility = () => {
      if (document.visibilityState === "visible") maybeReset();
    };
    window.addEventListener("pageshow", maybeReset);
    window.addEventListener("focus", maybeReset);
    document.addEventListener("visibilitychange", onVisibility);
    const ceiling = window.setTimeout(() => {
      busySinceRef.current = null;
      resetRef.current();
    }, ceilingMs);
    return () => {
      window.removeEventListener("pageshow", maybeReset);
      window.removeEventListener("focus", maybeReset);
      document.removeEventListener("visibilitychange", onVisibility);
      window.clearTimeout(ceiling);
    };
  }, [busy, ceilingMs]);
}
