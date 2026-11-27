/**
 * Relative time ("5m ago") for a signup timestamp.
 *
 * `nowMs` is passed by client components from a `now` read in useEffect
 * after mount. It must NOT default to Date.now() here: a Client Component
 * calling this during render would make Next.js prerendering fail on the
 * unstable current-time value. Without `nowMs` (before mount) the label
 * is empty — no rows render before mount anyway.
 */
export function timeAgo(iso: string, nowMs?: number): string {
  const then = new Date(iso).getTime();
  if (Number.isNaN(then)) return "";
  if (nowMs === undefined) return "";
  const diffMin = Math.max(0, Math.floor((nowMs - then) / 60_000));
  if (diffMin < 1) return "just now";
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffH = Math.floor(diffMin / 60);
  if (diffH < 24) return `${diffH}h ago`;
  const diffD = Math.floor(diffH / 24);
  return `${diffD}d ago`;
}
