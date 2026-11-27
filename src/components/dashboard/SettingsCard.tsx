"use client";

import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { cn } from "@/lib/utils";

const SUBDOMAIN_KEY = "ss_subdomain";
const EMAIL_PING_KEY = "ss_ping_email";
const SLACK_PING_KEY = "ss_ping_slack";

function Toggle({
  checked,
  onChange,
  label,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  label: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className={cn(
        "relative h-6 w-11 shrink-0 rounded-full border transition-colors duration-200",
        checked ? "border-primary bg-primary" : "border-white/20 bg-white/10"
      )}
    >
      <span
        className={cn(
          "absolute top-1/2 h-4 w-4 -translate-y-1/2 rounded-full bg-white transition-all duration-200",
          checked ? "left-6" : "left-1"
        )}
      />
    </button>
  );
}

export default function SettingsCard() {
  const [subdomain, setSubdomain] = useState("");
  const [subdomainSaved, setSubdomainSaved] = useState(false);
  const [emailPing, setEmailPing] = useState(false);
  const [slackPing, setSlackPing] = useState(false);

  useEffect(() => {
    try {
      setSubdomain(window.localStorage.getItem(SUBDOMAIN_KEY) ?? "");
      setEmailPing(window.localStorage.getItem(EMAIL_PING_KEY) === "1");
      setSlackPing(window.localStorage.getItem(SLACK_PING_KEY) === "1");
    } catch {
      // localStorage unavailable, settings just last this visit.
    }
  }, []);

  const saveSubdomain = () => {
    try {
      window.localStorage.setItem(SUBDOMAIN_KEY, subdomain.trim());
    } catch {
      // Ignore storage failures, the value still shows as saved below.
    }
    setSubdomainSaved(true);
    window.setTimeout(() => setSubdomainSaved(false), 2500);
  };

  const setPing = (key: string, value: boolean) => {
    try {
      window.localStorage.setItem(key, value ? "1" : "0");
    } catch {
      // Ignore storage failures.
    }
    if (key === EMAIL_PING_KEY) setEmailPing(value);
    else setSlackPing(value);
  };

  return (
    <motion.section
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25, ease: "easeOut" }}
      aria-label="Settings"
      className="rounded-2xl border border-white/10 bg-white/[0.03] p-5 backdrop-blur-sm sm:p-6"
    >
      <h2 className="text-lg font-bold tracking-tight">Settings</h2>
      <p className="mt-1 text-xs leading-relaxed text-white/50">
        Your links, your domain, your pings.
      </p>

      <div className="mt-5">
        <label className="flex flex-col gap-1.5">
          <span className="font-mono text-[10px] font-bold tracking-widest text-white/40 uppercase">
            Custom subdomain
          </span>
          <span className="text-xs leading-relaxed text-white/50">
            Your own subdomain for short links, instead of the shared one.
          </span>
          <span className="flex flex-col gap-2 sm:flex-row">
            <span className="flex min-w-0 flex-1 items-center rounded-lg border border-white/10 bg-white/5 focus-within:border-primary/60">
              <input
                type="text"
                value={subdomain}
                onChange={(e) => setSubdomain(e.target.value)}
                placeholder="go"
                autoComplete="off"
                className="w-full min-w-0 bg-transparent px-4 py-3 text-sm text-white placeholder:text-white/30 focus:outline-none"
              />
              <span className="shrink-0 pr-4 font-mono text-xs text-white/40">
                .signupsleuth.com
              </span>
            </span>
            <button
              type="button"
              onClick={saveSubdomain}
              className="shrink-0 rounded-lg border border-white/10 bg-white/5 px-5 py-3 font-mono text-xs font-bold tracking-widest text-white uppercase transition-all duration-200 hover:border-primary/50 hover:text-primary active:scale-[0.98]"
            >
              {subdomainSaved ? "Saved" : "Save"}
            </button>
          </span>
        </label>
        {subdomainSaved && (
          <p className="mt-2 text-xs text-primary">
            Saved. It connects when auth exists.
          </p>
        )}
      </div>

      <div className="mt-6 space-y-4 border-t border-white/10 pt-5">
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0">
            <p className="text-sm font-semibold">Ping per signup, by email</p>
            <p className="mt-0.5 text-xs leading-relaxed text-white/50">
              Get an email every time a signup lands. Connect Resend to send
              real emails.
            </p>
          </div>
          <Toggle
            checked={emailPing}
            onChange={(v) => setPing(EMAIL_PING_KEY, v)}
            label="Ping per signup by email"
          />
        </div>
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0">
            <p className="text-sm font-semibold">Ping per signup, in Slack</p>
            <p className="mt-0.5 text-xs leading-relaxed text-white/50">
              Get a Slack message every time a signup lands. Connect a Slack
              webhook to send real pings.
            </p>
          </div>
          <Toggle
            checked={slackPing}
            onChange={(v) => setPing(SLACK_PING_KEY, v)}
            label="Ping per signup in Slack"
          />
        </div>
      </div>
    </motion.section>
  );
}
