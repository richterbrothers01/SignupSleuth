"use client";

import Link from "next/link";
import { motion } from "framer-motion";
import { usePageReady } from "@/components/dashboard/page-ready";

export default function DonatePage() {
  // No fetch to wait for; release the shell skeleton on mount.
  usePageReady(true);
  return (
    <>
      <div className="mb-6">
        <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">Donate</h1>
        <p className="mt-1 text-sm text-white/50">
          Support SignupSleuth directly, if you want to.
        </p>
      </div>

      <motion.section
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.25, ease: "easeOut" }}
        aria-label="Donations"
        className="rounded-2xl border border-white/10 bg-white/[0.03] p-5 backdrop-blur-sm sm:p-6"
      >
        <h2 className="text-lg font-bold tracking-tight">
          Donations aren&apos;t set up yet
        </h2>
        <p className="mt-2 max-w-xl text-sm leading-relaxed text-white/50">
          There is no donation link here yet, because no donation method has
          been set up. When one is, it will appear on this page. Until then,
          the best way to support SignupSleuth is to use it and tell other
          creators which post brought your signups.
        </p>
        <Link
          href="/dashboard"
          className="mt-5 inline-block rounded-lg bg-primary px-5 py-3 font-mono text-xs font-bold tracking-widest text-[#101010] uppercase transition-all duration-200 hover:bg-primary/90 active:scale-[0.98]"
        >
          Back to dashboard
        </Link>
      </motion.section>
    </>
  );
}
