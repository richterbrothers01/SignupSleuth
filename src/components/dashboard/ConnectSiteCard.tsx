"use client";

import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { cn } from "@/lib/utils";
import CopyButton from "./CopyButton";

/**
 * "Connect your site": ONE line, installed site-wide once (root layout).
 * The snippet detects the signup wherever it happens — signup page,
 * modal, or inline form.
 *
 * Or hand it to a coding agent: the COPY FOR AI buttons copy a ready
 * prompt for Claude Code / Cursor / v0 / Windsurf / Copilot / Bolt.
 */

const SCRIPT_TAG =
  '<script src="https://sign.upsleuth.workers.dev/snippet.js"></script>';

function agentPrompt(agent: string): string {
  return [
    `Install SignupSleuth site-wide on my site (${agent}).`,
    ``,
    `Add this one line before </body> in my root layout/template so it loads on every page (site-wide, once):`,
    SCRIPT_TAG,
    ``,
    `Do not add a hidden field and do not change my signup form — the snippet reads the ss_ref code from the URL on any landing page, stores it, and detects the signup wherever it happens (signup page, modal, inline form), reporting it automatically after the account is created. Returning logins are never counted.`,
    ``,
    `Google/Apple sign-up leaves the site and returns straight to the app; the site-wide snippet is already on that landing page, so there call SignupSleuth.reportSignupIfNewAccount(user.createdAt) with the account creation time from my auth system. It reports only brand-new accounts, so returning users signing in with Google/Apple (including from the sign-in page) are never counted.`,
    ``,
    `Optional, two one-liners: when a signed-up user first does the core action in my app, call SignupSleuth.reportActivation("activated") so posts rank by activated users. If my signup form asks "how did you hear about us", pass that answer with SignupSleuth.reportSignup({ selfReport: answer }) after signup succeeds — never read it in the snippet itself.`,
    ``,
    `Then verify: open one of my SignupSleuth short links, check the signup page URL ends with ?ss_ref=<code>, create a test account, and confirm the signup appears in my SignupSleuth dashboard under that post. Tell me exactly which file you changed.`,
  ].join("\n");
}

const AGENTS = [
  { id: "claude-code", label: "Claude Code", viewBox: "0 0 24 24", fill: "#D97757", path: "m4.7144 15.9555 4.7174-2.6471.079-.2307-.079-.1275h-.2307l-.7893-.0486-2.6956-.0729-2.3375-.0971-2.2646-.1214-.5707-.1215-.5343-.7042.0546-.3522.4797-.3218.686.0608 1.5179.1032 2.2767.1578 1.6514.0972 2.4468.255h.3886l.0546-.1579-.1336-.0971-.1032-.0972L6.973 9.8356l-2.55-1.6879-1.3356-.9714-.7225-.4918-.3643-.4614-.1578-1.0078.6557-.7225.8803.0607.2246.0607.8925.686 1.9064 1.4754 2.4893 1.8336.3643.3035.1457-.1032.0182-.0728-.164-.2733-1.3539-2.4467-1.445-2.4893-.6435-1.032-.17-.6194c-.0607-.255-.1032-.4674-.1032-.7285L6.287.1335 6.6997 0l.9957.1336.419.3642.6192 1.4147 1.0018 2.2282 1.5543 3.0296.4553.8985.2429.8318.091.255h.1579v-.1457l.1275-1.706.2368-2.0947.2307-2.6957.0789-.7589.3764-.9107.7468-.4918.5828.2793.4797.686-.0668.4433-.2853 1.8517-.5586 2.9021-.3643 1.9429h.2125l.2429-.2429.9835-1.3053 1.6514-2.0643.7286-.8196.85-.9046.5464-.4311h1.0321l.759 1.1293-.34 1.1657-1.0625 1.3478-.8804 1.1414-1.2628 1.7-.7893 1.36.0729.1093.1882-.0183 2.8535-.607 1.5421-.2794 1.8396-.3157.8318.3886.091.3946-.3278.8075-1.967.4857-2.3072.4614-3.4364.8136-.0425.0304.0486.0607 1.5482.1457.6618.0364h1.621l3.0175.2247.7892.522.4736.6376-.079.4857-1.2142.6193-1.6393-.3886-3.825-.9107-1.3113-.3279h-.1822v.1093l1.0929 1.0686 2.0035 1.8092 2.5075 2.3314.1275.5768-.3218.4554-.34-.0486-2.2039-1.6575-.85-.7468-1.9246-1.621h-.1275v.17l.4432.6496 2.3436 3.5214.1214 1.0807-.17.3521-.6071.2125-.6679-.1214-1.3721-1.9246L14.38 17.959l-1.1414-1.9428-.1397.079-.674 7.2552-.3156.3703-.7286.2793-.6071-.4614-.3218-.7468.3218-1.4753.3886-1.9246.3157-1.53.2853-1.9004.17-.6314-.0121-.0425-.1397.0182-1.4328 1.9672-2.1796 2.9446-1.7243 1.8456-.4128.164-.7164-.3704.0667-.6618.4008-.5889 2.386-3.0357 1.4389-1.882.929-1.0868-.0062-.1579h-.0546l-6.3385 4.1164-1.1293.1457-.4857-.4554.0608-.7467.2307-.2429 1.9064-1.3114Z" },
  { id: "cursor", label: "Cursor", viewBox: "0 0 24 24", fill: "currentColor", path: "M11.503.131 1.891 5.678a.84.84 0 0 0-.42.726v11.188c0 .3.162.575.42.724l9.609 5.55a1 1 0 0 0 .998 0l9.61-5.55a.84.84 0 0 0 .42-.724V6.404a.84.84 0 0 0-.42-.726L12.497.131a1.01 1.01 0 0 0-.996 0M2.657 6.338h18.55c.263 0 .43.287.297.515L12.23 22.918c-.062.107-.229.064-.229-.06V12.335a.59.59 0 0 0-.295-.51l-9.11-5.257c-.109-.063-.064-.23.061-.23" },
  { id: "v0", label: "v0", viewBox: "0 0 24 24", fill: "currentColor", path: "M14.066 6.028v2.22h5.729q.075-.001.148.005l-5.853 5.752a2 2 0 0 1-.024-.309V8.247h-2.353v5.45c0 2.322 1.935 4.222 4.258 4.222h5.675v-2.22h-5.675q-.03 0-.059-.003l5.729-5.629q.006.082.006.166v5.465H24v-5.465a4.204 4.204 0 0 0-4.205-4.205zM0 8.245l8.28 9.266c.839.94 2.396.346 2.396-.914V8.245H8.19v5.44l-4.86-5.44Z" },
  { id: "windsurf", label: "Windsurf", viewBox: "0 0 24 24", fill: "currentColor", path: "M23.55 5.067c-1.2038-.002-2.1806.973-2.1806 2.1765v4.8676c0 .972-.8035 1.7594-1.7597 1.7594-.568 0-1.1352-.286-1.4718-.7659l-4.9713-7.1003c-.4125-.5896-1.0837-.941-1.8103-.941-1.1334 0-2.1533.9635-2.1533 2.153v4.8957c0 .972-.7969 1.7594-1.7596 1.7594-.57 0-1.1363-.286-1.4728-.7658L.4076 5.1598C.2822 4.9798 0 5.0688 0 5.2882v4.2452c0 .2147.0656.4228.1884.599l5.4748 7.8183c.3234.462.8006.8052 1.3509.9298 1.3771.313 2.6446-.747 2.6446-2.0977v-4.893c0-.972.7875-1.7593 1.7596-1.7593h.003a1.798 1.798 0 0 1 1.4718.7658l4.9723 7.0994c.4135.5905 1.05.941 1.8093.941 1.1587 0 2.1515-.9645 2.1515-2.153v-4.8948c0-.972.7875-1.7594 1.7596-1.7594h.194a.22.22 0 0 0 .2204-.2202v-4.622a.22.22 0 0 0-.2203-.2203Z" },
  { id: "copilot", label: "Copilot", viewBox: "0 0 24 24", fill: "currentColor", path: "M23.922 16.997C23.061 18.492 18.063 22.02 12 22.02 5.937 22.02.939 18.492.078 16.997A.641.641 0 0 1 0 16.741v-2.869a.883.883 0 0 1 .053-.22c.372-.935 1.347-2.292 2.605-2.656.167-.429.414-1.055.644-1.517a10.098 10.098 0 0 1-.052-1.086c0-1.331.282-2.499 1.132-3.368.397-.406.89-.717 1.474-.952C7.255 2.937 9.248 1.98 11.978 1.98c2.731 0 4.767.957 6.166 2.093.584.235 1.077.546 1.474.952.85.869 1.132 2.037 1.132 3.368 0 .368-.014.733-.052 1.086.23.462.477 1.088.644 1.517 1.258.364 2.233 1.721 2.605 2.656a.841.841 0 0 1 .053.22v2.869a.641.641 0 0 1-.078.256Zm-11.75-5.992h-.344a4.359 4.359 0 0 1-.355.508c-.77.947-1.918 1.492-3.508 1.492-1.725 0-2.989-.359-3.782-1.259a2.137 2.137 0 0 1-.085-.104L4 11.746v6.585c1.435.779 4.514 2.179 8 2.179 3.486 0 6.565-1.4 8-2.179v-6.585l-.098-.104s-.033.045-.085.104c-.793.9-2.057 1.259-3.782 1.259-1.59 0-2.738-.545-3.508-1.492a4.359 4.359 0 0 1-.355-.508Zm2.328 3.25c.549 0 1 .451 1 1v2c0 .549-.451 1-1 1-.549 0-1-.451-1-1v-2c0-.549.451-1 1-1Zm-5 0c.549 0 1 .451 1 1v2c0 .549-.451 1-1 1-.549 0-1-.451-1-1v-2c0-.549.451-1 1-1Zm3.313-6.185c.136 1.057.403 1.913.878 2.497.442.544 1.134.938 2.344.938 1.573 0 2.292-.337 2.657-.751.384-.435.558-1.15.558-2.361 0-1.14-.243-1.847-.705-2.319-.477-.488-1.319-.862-2.824-1.025-1.487-.161-2.192.138-2.533.529-.269.307-.437.808-.438 1.578v.021c0 .265.021.562.063.893Zm-1.626 0c.042-.331.063-.628.063-.894v-.02c-.001-.77-.169-1.271-.438-1.578-.341-.391-1.046-.69-2.533-.529-1.505.163-2.347.537-2.824 1.025-.462.472-.705 1.179-.705 2.319 0 1.211.175 1.926.558 2.361.365.414 1.084.751 2.657.751 1.21 0 1.902-.394 2.344-.938.475-.584.742-1.44.878-2.497Z" },
  { id: "bolt", label: "Bolt", viewBox: "0 0 16 16", fill: "currentColor", path: "M8.64368 11.7731C7.91976 11.7731 7.20901 11.5147 6.80099 10.9591L6.65707 11.6143L4 13L4.28684 11.6143L6.22186 3H8.59103L7.9066 6.03634C8.45941 5.44199 8.97273 5.22234 9.63083 5.22234C11.0523 5.22234 12 6.1397 12 7.81938C12 9.55074 10.9076 11.7731 8.64368 11.7731ZM9.55186 8.31036C9.55186 9.11144 8.97273 9.71871 8.22249 9.71871C7.8013 9.71871 7.4196 9.56366 7.16952 9.29233L7.53806 7.70309C7.81447 7.43176 8.13036 7.27671 8.49889 7.27671C9.06486 7.27671 9.55186 7.69017 9.55186 8.31036Z" },
  { id: "lovable", label: "Lovable", viewBox: "0 0 180 180", fill: "url(#lovable-gradient)", path: "M54.6052 0C83.9389 0 107.719 23.8424 107.719 53.2535V73.4931H125.395C154.729 73.4931 178.508 97.3355 178.508 126.747C178.508 156.158 154.729 180 125.395 180H1.4917V53.2535C1.4917 23.8424 25.2714 0 54.6052 0Z" },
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

const EXPANDED_WIDTH: Record<string, number> = {
  "claude-code": 124, cursor: 86, v0: 60, windsurf: 100,
  copilot: 92, bolt: 70, lovable: 96,
};

function AgentButtons() {
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [hoverId, setHoverId] = useState<string | null>(null);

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
      <div className="mt-3 flex flex-wrap items-center gap-2">
        {AGENTS.map((agent) => {
          const copied = copiedId === agent.id;
          const expanded = hoverId === agent.id || copied;
          return (
            <span key={agent.id} className="relative inline-flex">
              <AnimatePresence>
                {copied && (
                  <motion.span
                    role="status"
                    initial={{ opacity: 0, y: 6, scale: 0.85 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: 4, scale: 0.9 }}
                    transition={{ type: "spring", stiffness: 500, damping: 22, mass: 0.7 }}
                    className="absolute bottom-full left-1/2 z-20 mb-2 -translate-x-1/2 rounded-lg bg-primary px-2.5 py-1 text-[11px] font-bold whitespace-nowrap text-[#101010] shadow-lg"
                  >
                    Copied for {agent.label}
                    <span aria-hidden="true" className="absolute top-full left-1/2 -translate-x-1/2 border-[5px] border-transparent border-t-primary" />
                  </motion.span>
                )}
              </AnimatePresence>
            <motion.button
              type="button"
              onClick={() => copyFor(agent.id, agent.label)}
              onHoverStart={() => setHoverId(agent.id)}
              onHoverEnd={() => setHoverId(null)}
              onFocus={() => setHoverId(agent.id)}
              onBlur={() => setHoverId(null)}
              whileTap={{ scale: 0.94 }}
              initial={false}
              animate={{ width: expanded ? (copied ? 96 : EXPANDED_WIDTH[agent.id]) : 36 }}
              transition={{ type: "spring", stiffness: 420, damping: 20, mass: 0.75 }}
              className={cn(
                "inline-flex h-9 shrink-0 items-center gap-2 overflow-hidden rounded-full border pr-0 pl-[9px] text-xs font-bold whitespace-nowrap transition-colors duration-150",
                copied
                  ? "border-primary bg-primary text-[#101010]"
                  : "border-white/12 bg-white/[0.04] text-white/75 hover:border-white/25 hover:text-white"
              )}
              aria-label={`Copy install prompt for ${agent.label}`}
              title={agent.label}
            >
              {copied ? (
                <span aria-hidden="true" className="grid h-4 w-4 shrink-0 place-items-center text-[11px] font-black">✓</span>
              ) : (
                <svg aria-hidden="true" viewBox={agent.viewBox} className="h-4 w-4 shrink-0" fill={agent.fill}>
                  {agent.id === "lovable" && (
                    <defs>
                      <linearGradient id="lovable-gradient" x1="0" y1="0" x2="180" y2="180" gradientUnits="userSpaceOnUse">
                        <stop offset="0" stopColor="#4B73FF" />
                        <stop offset="0.45" stopColor="#FF4D8D" />
                        <stop offset="1" stopColor="#FF8A3D" />
                      </linearGradient>
                    </defs>
                  )}
                  <path d={agent.path} />
                </svg>
              )}
              <motion.span
                aria-hidden="true"
                initial={false}
                animate={{ opacity: expanded ? 1 : 0, x: expanded ? 0 : -4 }}
                transition={{ duration: 0.16, ease: "easeOut" }}
              >
                {copied ? "Copied" : agent.label}
              </motion.span>
            </motion.button>
            </span>
          );
        })}
      </div>
    </div>
  );
}

/** Editor-style code block: rounded, window dots, line numbers, syntax colours. */
function CodeBlock() {
  return (
    <div className="code-block-dark mt-4 overflow-hidden rounded-2xl border border-white/12 bg-[#0b0b0b] shadow-[0_18px_50px_-20px_rgba(0,0,0,0.9)]">
      <div className="flex items-center gap-2 border-b border-white/[0.07] bg-white/[0.03] px-4 py-2.5">
        <span aria-hidden="true" className="flex gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-[#ff5f57]" />
          <span className="h-2.5 w-2.5 rounded-full bg-[#febc2e]" />
          <span className="h-2.5 w-2.5 rounded-full bg-[#28c840]" />
        </span>
        <span className="ml-1 font-mono text-[11px] text-white/40">
          root layout — every page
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
            &quot;https://sign.upsleuth.workers.dev/snippet.js&quot;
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
      className="rounded-[24px] border border-primary/40 bg-primary/5 p-4 backdrop-blur-sm md:rounded-2xl md:p-6"
    >
      <h2 className="text-base font-bold tracking-tight md:text-lg">Connect your site</h2>
      <p className="mt-1 text-[13px] leading-relaxed text-white/60 md:text-xs md:text-white/50">
        Paste this one line site-wide, once — in your root layout so it
        loads on every page. That&apos;s it. SignupSleuth detects the
        signup wherever it happens: signup page, modal, or inline form.
      </p>

      <CodeBlock />

      <p className="mt-3 text-xs leading-relaxed text-white/50">
        A visitor clicks your short link and lands on your site with
        the link&apos;s code in the address bar, like{" "}
        <span className="rounded-md bg-white/[0.06] px-1.5 py-0.5 font-mono text-white/75">
          yoursite.com/signup?ss_ref=brave-482913
        </span>
        . The script stores the code on any landing page, watches for the
        signup wherever it happens, and reports it back once after the
        account is created. Returning logins are never counted. That is
        the whole integration.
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
