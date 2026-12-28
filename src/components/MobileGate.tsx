/**
 * Removed 29 Dec 2026: the mobile chassis (bottom tabs Feed/Create/
 * Insights, bottom sheets, push screens) replaced the "still in
 * production for mobile" blocker. Kept as a no-op export only because
 * snapshot pushes cannot delete files; nothing imports it.
 */
export default function MobileGate() {
  return null;
}
