"use client";

import { motion } from "framer-motion";
import CopyButton from "./CopyButton";

const SCRIPT_TAG =
  '<script src="https://signupsleuth.vercel.app/snippet.js"></script>';
const REPORT_CALL = "SignupSleuth.reportSignup();";

/**
 * "Connect your site": the one-line setup for any site's signup page.
 * Works on any site, any software — LearnMate is just one site that can
 * paste the line like any other. Includes the honest limit: without this
 * line, clicks are counted but signups cannot be seen.
 */
export default function ConnectSiteCard() {
  return (
    <motion.section
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25, ease: "easeOut" }}
      aria-label="Connect your site"
      className="rounded-2xl border border-primary/40 bg-primary/5 p-5 backdrop-blur-sm sm:p-6"
    >
      <h2 className="text-lg font-bold tracking-tight">Connect your site</h2>
      <p className="mt-1 text-xs leading-relaxed text-white/50">
        Paste this on your signup page. That is the whole setup. It works on
        any site, any software.
      </p>

      <div className="mt-5 space-y-4">
        <div>
          <p className="font-mono text-[10px] font-bold tracking-widest text-white/40 uppercase">
            Step 1 — Add this line to your signup page
          </p>
          <div className="mt-2 flex flex-wrap items-center gap-2 rounded-lg border border-white/10 bg-[#101010] px-3 py-2.5">
            <code className="min-w-0 flex-1 break-all font-mono text-xs text-white">
              {SCRIPT_TAG}
            </code>
            <CopyButton text={SCRIPT_TAG} />
          </div>
        </div>

        <div>
          <p className="font-mono text-[10px] font-bold tracking-widest text-white/40 uppercase">
            Step 2 — Call this after a signup succeeds
          </p>
          <div className="mt-2 flex flex-wrap items-center gap-2 rounded-lg border border-white/10 bg-[#101010] px-3 py-2.5">
            <code className="min-w-0 flex-1 break-all font-mono text-xs text-white">
              {REPORT_CALL}
            </code>
            <CopyButton text={REPORT_CALL} />
          </div>
          <p className="mt-2 text-xs leading-relaxed text-white/50">
            When someone clicks your short link and then signs up, this tells
            SignupSleuth which post brought them.
          </p>
        </div>
      </div>

      <p className="mt-5 rounded-lg border border-white/10 bg-white/[0.03] px-4 py-3 text-xs leading-relaxed text-white/60">
        Without this line, clicks are counted but signups cannot be seen — no
        tool can see a signup on a site that installs nothing.
      </p>
    </motion.section>
  );
}
