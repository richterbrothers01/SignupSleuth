"use client";

import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { cn } from "@/lib/utils";
import CopyButton from "./CopyButton";

/**
 * "Connect your site": ONE line. Paste the script tag on the signup page
 * and that is the whole setup — the snippet detects the signup itself.
 *
 * Or hand it to a coding agent: the COPY FOR AI buttons copy a ready
 * prompt for Claude Code / Cursor / v0 / Windsurf / Copilot / Bolt.
 * Claude Code gets the orb — a living ball, not a stale icon.
 */

const SCRIPT_TAG =
  '<script src="https://signupsleuth.vercel.app/snippet.js"></script>';

function agentPrompt(agent: string): string {
  return [
    `Install SignupSleuth on my signup page (${agent}).`,
    ``,
    `Add this one line before </body> on the page where people create an account (only that page, not site-wide):`,
    SCRIPT_TAG,
    ``,
    `That is the whole integration. Do not add a hidden field, do not change my signup form, and do not send anything yourself — the snippet reads the ss_ref code from the URL, stores it, and reports the signup after the account is created.`,
    ``,
    `Then verify: open one of my SignupSleuth short links, check the signup page URL ends with ?ss_ref=<code>, create a test account, and confirm the signup appears in my SignupSleuth dashboard under that post. Tell me exactly which file you changed.`,
  ].join("\n");
}

const AGENTS = [
  { id: "cursor", label: "Cursor", mark: "Cu" },
  { id: "v0", label: "v0", mark: "v0" },
  { id: "windsurf", label: "Windsurf", mark: "Wi" },
  { id: "copilot", label: "Copilot", mark: "Co" },
  { id: "bolt", label: "Bolt", mark: "Bo" },
  { id: "lovable", label: "Lovable", mark: "Lo" },
] as const;

async function copyText(text: string) {
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    const el = document.createElement("textarea");
    el.value = text;
    document.body.appendChild(el);
    el.select();
    document.execCommand("copy");
    document.body.removeChild(el);
  }
}

/** The Claude Code orb: a breathing lime ball with orbiting ring. */
function ClaudeOrb({ copied }: { copied: boolean }) {
  return (
    <span className="relative grid h-11 w-11 shrink-0 place-items-center">
      <motion.span
        aria-hidden="true"
        className="absolute inset-0 rounded-full border border-primary/40"
        animate={{ rotate: 360, scale: [1, 1.08, 1] }}
        transition={{
          rotate: { duration: 7, repeat: Infinity, ease: "linear" },
          scale: { duration: 2.4, repeat: Infinity, ease: "easeInOut" },
        }}
      >
        <span className="absolute -top-[3px] left-1/2 h-1.5 w-1.5 -translate-x-1/2 rounded-full bg-primary shadow-[0_0_8px_rgba(163,255,18,0.9)]" />
      </motion.span>
      <motion.span
        aria-hidden="true"
        className="h-8 w-8 rounded-full bg-[radial-gradient(circle_at_32%_28%,#eaffb0_0%,#a3ff12_42%,#4d7c0f_100%)] shadow-[0_0_22px_rgba(163,255,18,0.55)]"
        animate={
          copied
            ? { scale: [1, 1.28, 1], rotate: [0, -8, 0] }
            : { scale: [1, 1.07, 1], y: [0, -2, 0] }
        }
        transition={
          copied
            ? { duration: 0.45, ease: "easeOut" }
            : { duration: 2.4, repeat: Infinity, ease: "easeInOut" }
        }
      />
      <span
        aria-hidden="true"
        className="absolute font-mono text-[13px] font-black text-[#101010]"
      >
        {copied ? "✓" : "✳"}
      </span>
    </span>
  );
}

function AgentButtons() {
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const copyFor = async (id: string, label: string) => {
    await copyText(agentPrompt(label));
    setCopiedId(id);
    window.setTimeout(() => setCopiedId(null), 2200);
  };

  return (
    <div className="mt-6 border-t border-white/10 pt-5">
      <p className="font-mono text-[10px] font-bold tracking-widest text-white/40 uppercase">
        Copy for AI — let your coding agent install it
      </p>

      <motion.button
        type="button"
        onClick={() => copyFor("claude-code", "Claude Code")}
        whileHover={{ y: -2, scale: 1.01 }}
        whileTap={{ scale: 0.97 }}
        transition={{ type: "spring", stiffness: 420, damping: 24 }}
        className={cn(
          "mt-3 flex w-full items-center gap-3.5 rounded-2xl border px-4 py-3 text-left transition-colors duration-200",
          copiedId === "claude-code"
            ? "border-primary bg-primary/15"
            : "border-primary/40 bg-primary/[0.06] hover:border-primary/70 hover:bg-primary/10"
        )}
      >
        <ClaudeOrb copied={copiedId === "claude-code"} />
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-bold text-white">
            Claude Code
          </span>
          <span className="block text-xs leading-relaxed text-white/50">
            Copy the install prompt, paste it in your terminal agent.
          </span>
        </span>
        <AnimatePresence mode="wait" initial={false}>
          <motion.span
            key={copiedId === "claude-code" ? "copied" : "copy"}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.16, ease: "easeOut" }}
            className="shrink-0 rounded-full bg-primary px-3.5 py-1.5 font-mono text-[11px] font-black tracking-wide text-[#101010]"
          >
            {copiedId === "claude-code" ? "✓ Copied" : "Copy prompt"}
          </motion.span>
        </AnimatePresence>
      </motion.button>

      <div className="mt-3 flex flex-wrap gap-2">
        {AGENTS.map((agent, i) => {
          const copied = copiedId === agent.id;
          return (
            <motion.button
              key={agent.id}
              type="button"
              onClick={() => copyFor(agent.id, agent.label)}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{
                duration: 0.25,
                delay: Math.min(i * 0.05, 0.25),
                ease: "easeOut",
              }}
              whileHover={{ y: -2, scale: 1.04 }}
              whileTap={{ scale: 0.94 }}
              className={cn(
                "inline-flex items-center gap-2 rounded-full border py-1.5 pr-4 pl-1.5 text-xs font-bold transition-colors duration-200",
                copied
                  ? "border-primary bg-primary text-[#101010]"
                  : "border-white/12 bg-white/[0.04] text-white/75 hover:border-primary/60 hover:text-white"
              )}
              aria-label={`Copy install prompt for ${agent.label}`}
            >
              <span
                aria-hidden="true"
                className={cn(
                  "grid h-7 w-7 place-items-center rounded-full font-mono text-[10px] font-black",
                  copied
                    ? "bg-[#101010] text-primary"
                    : "bg-white/10 text-primary"
                )}
              >
                {copied ? "✓" : agent.mark}
              </span>
              {copied ? "Copied" : agent.label}
            </motion.button>
          );
        })}
      </div>
    </div>
  );
}

/** Editor-style code block: rounded, window dots, line numbers, syntax colours. */
function CodeBlock() {
  return (
    <div className="mt-4 overflow-hidden rounded-2xl border border-white/12 bg-[#0b0b0b] shadow-[0_18px_50px_-20px_rgba(0,0,0,0.9)]">
      <div className="flex items-center gap-2 border-b border-white/[0.07] bg-white/[0.03] px-4 py-2.5">
        <span aria-hidden="true" className="flex gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-[#ff5f57]" />
          <span className="h-2.5 w-2.5 rounded-full bg-[#febc2e]" />
          <span className="h-2.5 w-2.5 rounded-full bg-[#28c840]" />
        </span>
        <span className="ml-1 font-mono text-[11px] text-white/40">
          signup page
        </span>
        <span className="ml-auto">
          <CopyButton text={SCRIPT_TAG} />
        </span>
      </div>
      <div className="flex items-start gap-3 overflow-x-auto px-4 py-3.5">
        <span
          aria-hidden="true"
          className="shrink-0 pt-px text-right font-mono text-xs leading-6 text-white/25 select-none"
        >
          1
        </span>
        <code className="min-w-0 font-mono text-xs leading-6 break-all whitespace-pre-wrap">
          <span className="text-white/50">&lt;</span>
          <span className="font-bold text-[#ff7a93]">script</span>{" "}
          <span className="text-[#ffd479]">src</span>
          <span className="text-white/50">=</span>
          <span className="text-[#a3ff12]">
            &quot;https://signupsleuth.vercel.app/snippet.js&quot;
          </span>
          <span className="text-white/50">&gt;&lt;/</span>
          <span className="font-bold text-[#ff7a93]">script</span>
          <span className="text-white/50">&gt;</span>
          <motion.span
            aria-hidden="true"
            className="ml-1 inline-block h-3.5 w-[7px] translate-y-[3px] rounded-[2px] bg-primary"
            animate={{ opacity: [1, 0, 1] }}
            transition={{ duration: 1.1, repeat: Infinity, ease: "easeInOut" }}
          />
        </code>
      </div>
    </div>
  );
}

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

      <CodeBlock />

      <p className="mt-3 text-xs leading-relaxed text-white/50">
        A visitor clicks your short link and lands on your signup page with
        the link&apos;s code in the address bar, like{" "}
        <span className="rounded-md bg-white/[0.06] px-1.5 py-0.5 font-mono text-white/75">
          yoursite.com/signup?ss_ref=brave-482913
        </span>
        . The script watches the signup form and reports the signup back to
        SignupSleuth once, after the account is created. That is the whole
        integration.
      </p>

      <AgentButtons />

      <div className="mt-6 border-t border-white/10 pt-5">
        <p className="font-mono text-[10px] font-bold tracking-widest text-white/40 uppercase">
          Test it
        </p>
        <ol className="mt-2 list-decimal space-y-1 pl-5 text-xs leading-relaxed text-white/60">
          <li>Create a link on the SignupSleuth dashboard.</li>
          <li>
            Open the short link. Check the address bar: it must end in{" "}
            <span className="font-mono text-white/80">
              ?ss_ref=&lt;your code&gt;
            </span>
            .
          </li>
          <li>Sign up with a test account.</li>
          <li>
            Open the dashboard. The signup shows under that post, and clicks
            go up by 1.
          </li>
        </ol>
      </div>

      <p className="mt-5 rounded-xl border border-white/10 bg-white/[0.03] px-4 py-3 text-xs leading-relaxed text-white/60">
        Without this line, clicks are counted but signups cannot be seen — no
        tool can see a signup on a site that installs nothing.
      </p>
    </motion.section>
  );
}
