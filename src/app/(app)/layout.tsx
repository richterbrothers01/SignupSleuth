import type { ReactNode } from "react";
import { auth } from "@clerk/nextjs/server";
import DashboardShell from "@/components/dashboard/DashboardShell";

/**
 * Shared app layout (29 Nov 2026): the shell mounts ONCE and persists
 * across every app page — /dashboard, /groups, /analytics, /settings,
 * /subscribe, /donate and the legal pages. Navigating between them no
 * longer remounts the sidebar or replays its entrance, so the glide
 * pill visibly travels from the old item to the new one and only the
 * main content animates.
 *
 * Signed-out visitors never see the shell: legal pages render their own
 * public layout instead, and the protected app pages redirect to /login
 * in the proxy before they get here.
 */
export default async function AppLayout({
  children,
}: {
  children: ReactNode;
}) {
  const { userId } = await auth();
  if (!userId) return <>{children}</>;
  return <DashboardShell>{children}</DashboardShell>;
}
