import type { ReactNode } from "react";
import { Suspense } from "react";
import { auth } from "@clerk/nextjs/server";
import DashboardShell from "@/components/dashboard/DashboardShell";
import { GenericPageSkeleton } from "@/components/dashboard/Skeleton";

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
 *
 * FIX 29 Nov 2026 ~13:45 IST: the auth() check used to run at the top
 * level of this layout. With Cache Components on, dynamic data access
 * outside a Suspense boundary fails the build at prerender time — the
 * likely cause of the failed Vercel deploy of commit 2143ee1 (npm run
 * build exited with 1; the deployment log is the final confirmation).
 * So auth() now lives in the async AppShell component inside a
 * Suspense boundary, the same pattern the legal pages in this route
 * group already use.
 */
async function AppShell({ children }: { children: ReactNode }) {
  const { userId } = await auth();
  if (!userId) return <>{children}</>;
  return <DashboardShell>{children}</DashboardShell>;
}

export default function AppLayout({
  children,
}: {
  children: ReactNode;
}) {
  return (
    <Suspense
      fallback={
        <main className="dark min-h-screen bg-[#101010] px-4 py-8 text-white sm:px-6">
          <div className="mx-auto w-full max-w-5xl">
            <GenericPageSkeleton />
          </div>
        </main>
      }
    >
      <AppShell>{children}</AppShell>
    </Suspense>
  );
}
