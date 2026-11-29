"use client";

import { motion } from "framer-motion";
import CopyButton from "./CopyButton";

/**
 * "Connect your site": ONE line. Paste the script tag on the signup page
 * and that is the whole setup — the snippet detects the signup itself, so
 * there is no second call to write. It works on any site, any software.
 *
 * The full per-language guide (including the server-side path and the
 * optional manual reportSignup() override) lives in INTEGRATION_GUIDE.md.
 * This card shows the one line only, on purpose.
 */

const SCRIPT_TAG =
  '<script src="https://signupsleuth.vercel.app/snippet.js"></script>';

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
        Paste this one line on your signup page. That&apos;s it —
        SignupSleuth detects the signup automatically.
      </p>

      <div className="mt-4 flex flex-wrap items-center gap-2 rounded-lg border border-white/10 bg-[#101010] px-3 py-2.5">
        <code className="min-w-0 flex-1 break-all font-mono text-xs text-white">
          {SCRIPT_TAG}
        </code>
        <CopyButton text={SCRIPT_TAG} />
      </div>

      <p className="mt-3 text-xs leading-relaxed text-white/50">
        A visitor clicks your short link and lands on your signup page with
        the link&apos;s code in the address bar, like{" "}
        <span className="font-mono text-white/70">
          yoursite.com/signup?ss_ref=brave-4821
        </span>
        . The script watches the signup form and reports the signup back to
        SignupSleuth once, after the account is created. That is the whole
        integration.
      </p>

      {/* Test it */}
      <div className="mt-6 border-t border-white/10 pt-5">
        <p className="font-mono text-[10px] font-bold tracking-widest text-white/40 uppercase">
          Test it
        </p>
        <ol className="mt-2 list-decimal space-y-1 pl-5 text-xs leading-relaxed text-white/60">
          <li>Create a link on the SignupSleuth dashboard.</li>
          <li>
            Open the short link. Check the address bar: it must end in{" "}
            <span className="font-mono text-white/80">?ss_ref=&lt;your code&gt;</span>.
          </li>
          <li>Sign up with a test account.</li>
          <li>
            Open the dashboard. The signup shows under that post, and clicks
            go up by 1.
          </li>
        </ol>
      </div>

      <p className="mt-5 rounded-lg border border-white/10 bg-white/[0.03] px-4 py-3 text-xs leading-relaxed text-white/60">
        Without this line, clicks are counted but signups cannot be seen — no
        tool can see a signup on a site that installs nothing.
      </p>
    </motion.section>
  );
}
