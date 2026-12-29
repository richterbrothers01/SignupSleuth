"use client";

import { motion } from "framer-motion";
import { cn } from "@/lib/utils";

/**
 * Per-page skeleton loaders: each one prints the outline of its own
 * page — title where the title sits, button shapes where buttons sit,
 * one big block where a big card sits. Single loader per transition:
 * pages render these while their data loads, no route-level duplicate.
 */

export function SkeletonBar({ className }: { className?: string }) {
  return (
    <span aria-hidden="true" className={cn("relative block overflow-hidden rounded-md bg-white/10", className)}>
      <motion.span aria-hidden="true" className="ss-skeleton-shimmer absolute inset-y-0 w-1/2 bg-gradient-to-r from-transparent via-primary/15 to-transparent" animate={{ x: ["-120%", "260%"] }} transition={{ duration: 1.4, repeat: Infinity, ease: "easeInOut" }} />
    </span>
  );
}

function Shell({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.2, ease: "easeOut" }} aria-busy="true" className="ss-skeleton dark text-white">
      <span className="sr-only" role="status">{label}</span>
      <div aria-hidden="true">{children}</div>
    </motion.div>
  );
}

function Title({ w = "w-80" }: { w?: string }) {
  return (<><SkeletonBar className={`h-8 ${w} max-w-full`} /><SkeletonBar className="mt-2 h-4 w-56 max-w-full" /></>);
}

function Card({ className, children }: { className?: string; children?: React.ReactNode }) {
  return <div className={cn("rounded-2xl border border-white/10 bg-white/[0.03] p-5 backdrop-blur-sm sm:p-6", className)}>{children}</div>;
}

export function DashboardSkeleton() {
  return (
    <Shell label="Loading your dashboard">
      <Title w="w-96" />
      <div className="mt-6 mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[0,1,2,3].map(i => (<div key={i} className="rounded-2xl border border-white/10 bg-white/[0.03] p-4"><SkeletonBar className="h-3 w-16" /><SkeletonBar className="mt-3 h-7 w-20 max-w-full" /></div>))}
      </div>
      <div className="space-y-4">
        <Card><SkeletonBar className="h-5 w-44" /><div className="mt-4 flex gap-2">{[0,1,2].map(i=><SkeletonBar key={i} className="h-8 w-28 rounded-full" />)}</div></Card>
        <Card><SkeletonBar className="h-5 w-36" /><SkeletonBar className="mt-4 h-11 w-full rounded-xl" /><SkeletonBar className="mt-3 h-12 w-full rounded-xl" /></Card>
        <Card>
          <SkeletonBar className="h-5 w-28" /><SkeletonBar className="mt-4 h-10 w-full rounded-full" />
          <div className="mt-3 flex gap-2">{[0,1,2,3,4].map(i=><SkeletonBar key={i} className="h-8 w-20 rounded-full" />)}</div>
          {[0,1].map(i=>(<div key={i} className="mt-3 rounded-xl border border-white/10 p-4"><div className="flex justify-between"><SkeletonBar className="h-4 w-32" /><SkeletonBar className="h-4 w-24" /></div><SkeletonBar className="mt-3 h-4 w-64 max-w-full" /><div className="mt-3 flex justify-end gap-2"><SkeletonBar className="h-8 w-24 rounded-lg" /><SkeletonBar className="h-8 w-20 rounded-lg" /></div></div>))}
        </Card>
        <Card><SkeletonBar className="h-5 w-40" /><SkeletonBar className="mt-4 h-24 w-full rounded-2xl" /><div className="mt-4 flex flex-wrap gap-2">{[0,1,2,3,4,5,6].map(i=><SkeletonBar key={i} className="h-9 w-28 rounded-full" />)}</div></Card>
      </div>
    </Shell>
  );
}

export function GroupsSkeleton() {
  return (
    <Shell label="Loading your groups">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {[0,1,2,3,4,5].map(i => (
          <div key={i} className="rounded-2xl border border-white/10 bg-white/[0.03] p-5">
            <div className="flex items-center justify-between gap-2"><SkeletonBar className="h-5 w-32 max-w-full" /><SkeletonBar className="h-6 w-14 rounded-full" /></div>
            <SkeletonBar className="mt-4 h-3.5 w-48 max-w-full" /><SkeletonBar className="mt-2 h-3.5 w-36 max-w-full" />
            <div className="mt-5 flex gap-2"><SkeletonBar className="h-9 flex-1 rounded-lg" /><SkeletonBar className="h-9 w-20 rounded-lg" /></div>
          </div>
        ))}
      </div>
    </Shell>
  );
}

export function SettingsSkeleton() {
  return (
    <Shell label="Loading settings">
      <Title w="w-40" />
      <div className="mt-6 space-y-4">
        <Card>
          <SkeletonBar className="h-5 w-24" />
          {[0,1,2].map(i=>(<div key={i} className="mt-4 flex items-center justify-between gap-4"><div className="flex-1"><SkeletonBar className="h-4 w-40 max-w-full" /><SkeletonBar className="mt-2 h-3.5 w-64 max-w-full" /></div><SkeletonBar className="h-9 w-28 shrink-0 rounded-lg" /></div>))}
        </Card>
        <Card>
          <SkeletonBar className="h-5 w-32" /><SkeletonBar className="mt-3 h-4 w-80 max-w-full" />
          <SkeletonBar className="mt-5 h-10 w-40 rounded-lg" />
        </Card>
      </div>
    </Shell>
  );
}

export function SubscribeSkeleton() {
  return (
    <Shell label="Loading subscribe">
      <Title w="w-48" />
      <div className="mt-6 grid grid-cols-1 gap-4 md:grid-cols-2">
        {[0,1].map(i => (
          <Card key={i}>
            <SkeletonBar className="h-5 w-24" /><SkeletonBar className="mt-4 h-10 w-32" /><SkeletonBar className="mt-2 h-4 w-40" />
            <div className="mt-5 space-y-3">{[0,1,2,3].map(j=><SkeletonBar key={j} className="h-4 w-full" />)}</div>
            <SkeletonBar className="mt-6 h-11 w-full rounded-xl" />
          </Card>
        ))}
      </div>
    </Shell>
  );
}

export function DonateSkeleton() {
  return (
    <Shell label="Loading donate">
      <Title w="w-36" />
      <Card className="mt-6">
        <SkeletonBar className="h-5 w-56 max-w-full" /><SkeletonBar className="mt-3 h-4 w-full" /><SkeletonBar className="mt-2 h-4 w-4/5" />
        <div className="mt-5 flex flex-wrap gap-2">{[0,1,2,3].map(i=><SkeletonBar key={i} className="h-10 w-24 rounded-full" />)}</div>
        <SkeletonBar className="mt-5 h-11 w-48 rounded-xl" />
      </Card>
    </Shell>
  );
}

export function AnalyticsSkeleton() {
  return (
    <Shell label="Loading analytics">
      <Title w="w-48" />
      <div className="mt-6 flex flex-wrap gap-2"><SkeletonBar className="h-[38px] w-44 rounded-full" /><SkeletonBar className="h-[38px] w-56 rounded-full" /></div>
      <div className="mt-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[0,1,2,3].map(i=>(<div key={i} className="rounded-2xl border border-white/10 bg-white/[0.03] p-4"><SkeletonBar className="h-4 w-16" /><SkeletonBar className="mt-2 h-7 w-14" /></div>))}
      </div>
      <Card className="mt-4"><SkeletonBar className="h-4 w-40" /><SkeletonBar className="mt-3 h-5 w-64 max-w-full" /></Card>
      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        {[0,1].map(i=>(<Card key={i}><SkeletonBar className="h-7 w-48 max-w-full" /><SkeletonBar className="mt-1 h-4 w-32" /><SkeletonBar className="mt-4 h-[260px] w-full" /></Card>))}
      </div>
    </Shell>
  );
}

export function LegalSkeleton() {
  return (
    <Shell label="Loading page">
      <Title w="w-72" />
      <Card className="mt-6">
        {[0,1,2,3,4,5].map(i=>(<SkeletonBar key={i} className="mt-3 h-4 w-full first:mt-0" />))}
        <SkeletonBar className="mt-6 h-5 w-48" />
        {[0,1,2].map(i=>(<SkeletonBar key={i} className="mt-3 h-4 w-full" />))}
      </Card>
    </Shell>
  );
}


export function InsightsSkeleton() {
  return (
    <Shell label="Loading insights">
      <Title w="w-44" />
      <div className="mt-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[0,1,2,3].map(i=>(<div key={i} className="rounded-2xl border border-white/10 bg-white/[0.03] p-4"><SkeletonBar className="h-3 w-20" /><SkeletonBar className="mt-3 h-7 w-16 max-w-full" /><SkeletonBar className="mt-2 h-3 w-24 max-w-full" /></div>))}
      </div>
      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        {[0,1,2,3].map(i=>(<Card key={i}><SkeletonBar className="h-6 w-44 max-w-full" /><SkeletonBar className="mt-1 h-4 w-64 max-w-full" />{[0,1,2].map(j=>(<SkeletonBar key={j} className="mt-4 h-9 w-full rounded-xl" />))}</Card>))}
      </div>
      <Card className="mt-4"><SkeletonBar className="h-6 w-40" /><SkeletonBar className="mt-4 h-32 w-full rounded-2xl" /></Card>
    </Shell>
  );
}
