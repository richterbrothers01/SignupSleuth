"use client";

import { motion } from "framer-motion";
import { cn } from "@/lib/utils";

/**
 * Skeleton loaders — the ONLY loading treatment in the app.
 * No spinners, no generic "Loading…" text: every wait shows the
 * shape of the page that is coming, shimmering in the site's
 * dark + lime vibe, then the real content fades in over it.
 */

export function SkeletonBar({ className }: { className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "relative block overflow-hidden rounded-md bg-white/10",
        className
      )}
    >
      <motion.span
        aria-hidden="true"
        className="absolute inset-y-0 w-1/2 bg-gradient-to-r from-transparent via-primary/15 to-transparent"
        animate={{ x: ["-120%", "260%"] }}
        transition={{ duration: 1.4, repeat: Infinity, ease: "easeInOut" }}
      />
    </span>
  );
}

export function SkeletonCard({
  className,
  children,
}: {
  className?: string;
  children?: React.ReactNode;
}) {
  return (
    <div
      aria-hidden="true"
      className={cn(
        "rounded-2xl border border-white/10 bg-white/[0.03] p-5 backdrop-blur-sm sm:p-6",
        className
      )}
    >
      {children ?? (
        <>
          <SkeletonBar className="h-5 w-44 max-w-full" />
          <SkeletonBar className="mt-2 h-3.5 w-72 max-w-full" />
          <SkeletonBar className="mt-5 h-11 w-full rounded-lg" />
          <SkeletonBar className="mt-3 h-11 w-2/3 rounded-lg" />
        </>
      )}
    </div>
  );
}

function PageShell({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.2, ease: "easeOut" }}
      aria-busy="true"
      className="dark text-white"
    >
      <span className="sr-only" role="status">
        {label}
      </span>
      <div aria-hidden="true">
        <SkeletonBar className="h-8 w-80 max-w-full" />
        <SkeletonBar className="mt-2 h-4 w-56 max-w-full" />
      </div>
      <div className="mt-6">{children}</div>
    </motion.div>
  );
}

export function DashboardSkeleton() {
  return (
    <PageShell label="Loading your dashboard">
      <div aria-hidden="true" className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <div
            key={i}
            className="rounded-2xl border border-white/10 bg-white/[0.03] p-4"
          >
            <SkeletonBar className="h-3 w-16" />
            <SkeletonBar className="mt-3 h-7 w-20 max-w-full" />
          </div>
        ))}
      </div>
      <div className="space-y-4">
        <SkeletonCard />
        <SkeletonCard>
          <SkeletonBar className="h-5 w-36" />
          {[0, 1, 2].map((i) => (
            <SkeletonBar key={i} className="mt-4 h-14 w-full rounded-xl" />
          ))}
        </SkeletonCard>
        <SkeletonCard />
      </div>
    </PageShell>
  );
}

export function GroupsSkeleton() {
  return (
    <div aria-busy="true">
      <span className="sr-only" role="status">
        Loading your groups
      </span>
      <div
        aria-hidden="true"
        className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3"
      >
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <div
            key={i}
            className="rounded-2xl border border-white/10 bg-white/[0.03] p-5"
          >
            <div className="flex items-center justify-between gap-2">
              <SkeletonBar className="h-5 w-32 max-w-full" />
              <SkeletonBar className="h-4 w-14" />
            </div>
            <SkeletonBar className="mt-4 h-3.5 w-48 max-w-full" />
            <SkeletonBar className="mt-2 h-3.5 w-36 max-w-full" />
            <SkeletonBar className="mt-5 h-9 w-full rounded-lg" />
          </div>
        ))}
      </div>
    </div>
  );
}

export function AnalyticsPageSkeleton() {
  return (
    <PageShell label="Loading analytics">
      <div aria-hidden="true" className="mb-4 flex flex-wrap gap-3">
        <SkeletonBar className="h-[38px] w-44 rounded-lg" />
        <SkeletonBar className="h-[38px] w-56 rounded-lg" />
      </div>
      <div aria-hidden="true" className="mb-4 grid grid-cols-3 gap-3">
        {[0, 1, 2].map((i) => (
          <SkeletonCard key={i}>
            <SkeletonBar className="h-4 w-16 max-w-full" />
            <SkeletonBar className="mt-2 h-8 w-14 max-w-full" />
          </SkeletonCard>
        ))}
      </div>
      <SkeletonCard>
        <SkeletonBar className="h-7 w-48 max-w-full" />
        <SkeletonBar className="mt-4 h-[260px] w-full rounded-xl" />
      </SkeletonCard>
    </PageShell>
  );
}

export function SettingsSkeleton() {
  return (
    <PageShell label="Loading settings">
      <div className="space-y-4">
        <SkeletonCard />
        <SkeletonCard />
      </div>
    </PageShell>
  );
}

export function GenericPageSkeleton({ label = "Loading page" }: { label?: string }) {
  return (
    <PageShell label={label}>
      <div className="space-y-4">
        <SkeletonCard />
        <SkeletonCard>
          <SkeletonBar className="h-5 w-40" />
          <SkeletonBar className="mt-4 h-3.5 w-full" />
          <SkeletonBar className="mt-2 h-3.5 w-5/6" />
          <SkeletonBar className="mt-2 h-3.5 w-2/3" />
        </SkeletonCard>
      </div>
    </PageShell>
  );
}
