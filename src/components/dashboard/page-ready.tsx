"use client";

import { createContext, useContext, useEffect } from "react";
import { usePathname } from "next/navigation";

/**
 * ONE skeleton rule (27 Dec 2026): the shell owns the only skeleton.
 * It appears the instant a nav item is clicked and stays up — one
 * continuous skeleton, never a second one — until the destination
 * page reports through this context that its data is ready. Pages
 * must NOT render their own skeleton; they call usePageReady(!loading)
 * and the shell reveals them when it fires.
 */
export type PageReadyContextValue = {
  /** Path the shell skeleton is currently gating, or null. */
  gatePath: string | null;
  /** Called by a page when its data is ready to show. */
  reportReady: (path: string) => void;
};

export const PageReadyContext = createContext<PageReadyContextValue>({
  gatePath: null,
  reportReady: () => {},
});

/**
 * Report this page ready to the shell once `ready` is true. Re-runs
 * when a new gate appears for this path, so a page that was already
 * ready still releases a skeleton raised after it mounted.
 */
export function usePageReady(ready: boolean) {
  const { gatePath, reportReady } = useContext(PageReadyContext);
  const pathname = usePathname() ?? "";
  useEffect(() => {
    if (ready && pathname) reportReady(pathname);
  }, [ready, pathname, gatePath, reportReady]);
}
