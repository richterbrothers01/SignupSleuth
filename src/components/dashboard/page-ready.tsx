"use client";

import { createContext, useContext, useEffect } from "react";
import { usePathname } from "next/navigation";

/**
 * Skeleton rule (27 Dec 2026): the shell owns the only skeleton and
 * it is NOT compulsory — content shows as soon as it is ready, the
 * skeleton appears only if loading passes 300ms, and it auto-
 * dismisses after 4s. Pages must NOT render their own skeleton;
 * they call usePageReady(!loading) and the shell reveals them the
 * moment it fires. The shell remembers reported-ready paths so an
 * instant-ready page (Settings) can never be re-gated by the
 * route-change effect in the same batch.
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
