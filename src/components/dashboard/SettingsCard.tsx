"use client";

import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { cn } from "@/lib/utils";

/**
 * Per-account settings (signup pings), stored
 * server-side in the `settings` table keyed by Clerk user id and read
 * through /api/settings. A new account sees the defaults — empty
 * both pings off — never another account's values.
 *
 * (28 Nov 2026: these values used to live in the browser's
 * localStorage, which is per-browser, not per-account — a new account
 * in the same browser saw the old account's settings. That was half of
 * the data-leak bug.)
 */

function Toggle({
  checked,
  onChange,
  label,
  disabled,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  label: string;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={cn(
        "relative h-6 w-11 shrink-0 rounded-full border transition-colors duration-200 disabled:opacity-40",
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
  const [emailPing, setEmailPing] = useState(false);
  const [slackPing, setSlackPing] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [saveError, setSaveError] = useState("");

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const res = await fetch("/api/settings");
        if (!res.ok) throw new Error("Could not load settings.");
        const data = (await res.json()) as {
          settings?: {
            emailPing?: boolean;
            slackPing?: boolean;
          };
        };
        if (!alive) return;
        setEmailPing(data.settings?.emailPing ?? false);
        setSlackPing(data.settings?.slackPing ?? false);
      } catch {
        if (alive) setLoadError("Settings could not be loaded. They will show the defaults.");
      } finally {
        if (alive) setLoading(false);
      }
    })();
    return () => {
      alive = false;
    };
  }, []);

  const saveSettings = async (next: {
    emailPing?: boolean;
    slackPing?: boolean;
  }) => {
    setSaveError("");
    try {
      const res = await fetch("/api/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(next),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(data.error ?? "Could not save settings.");
    } catch (err) {
      setSaveError(
        err instanceof Error ? err.message : "Could not save settings."
      );
    }
  };

  const setPing = (key: "emailPing" | "slackPing", value: boolean) => {
    if (key === "emailPing") setEmailPing(value);
    else setSlackPing(value);
    void saveSettings({ [key]: value });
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
        Your signup pings.
      </p>

      {loadError && (
        <p className="mt-3 rounded-lg border border-red-500/40 bg-red-500/10 px-4 py-3 text-xs leading-relaxed text-red-300">
          {loadError}
        </p>
      )}

      <div className="mt-5 space-y-4">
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
            onChange={(v) => setPing("emailPing", v)}
            label="Ping per signup by email"
            disabled={loading}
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
            onChange={(v) => setPing("slackPing", v)}
            label="Ping per signup in Slack"
            disabled={loading}
          />
        </div>
      </div>

      {saveError && (
        <p className="mt-4 rounded-lg border border-red-500/40 bg-red-500/10 px-4 py-3 text-xs leading-relaxed text-red-300">
          {saveError}
        </p>
      )}
    </motion.section>
  );
}
