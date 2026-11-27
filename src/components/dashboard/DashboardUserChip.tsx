"use client";

import { useUser } from "@clerk/nextjs";

/**
 * Small "Signed in as ..." line under the dashboard heading.
 * Only rendered when Clerk is configured, so the hook always runs inside
 * a ClerkProvider. Renders nothing while loading or when signed out.
 */
export default function DashboardUserChip() {
  const { user, isLoaded } = useUser();
  if (!isLoaded || !user) return null;
  const label =
    user.primaryEmailAddress?.emailAddress ??
    user.username ??
    user.firstName ??
    "Signed in";
  return <p className="mt-1 text-xs text-white/40">Signed in as {label}</p>;
}
