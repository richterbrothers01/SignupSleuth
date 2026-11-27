"use client";

import { useEffect, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { cn } from "@/lib/utils";

const STORAGE_KEY = "ss_onboarding_dismissed";

export interface OnboardingProgress {
  hasLink: boolean;
  hasClick: boolean;
  hasSignup: boolean;
}

const STEPS: {
  title: string;
  detail: string;
  done: (p: OnboardingProgress) => boolean;
}[] = [
  {
    title: "Create your first link",
    detail: "Paste the page people sign up on and give the link a post name.",
    done: (p) => p.hasLink,
  },
  {
    title: "Post it somewhere",
    detail: "Put the short link in your bio, caption, or post.",
    done: (p) => p.hasClick,
  },
  {
    title: "Watch the first signup land",
    detail: "When someone signs up through your link, it shows up below.",
    done: (p) => p.hasSignup,
  },
];

export default function OnboardingCard({
  progress,
}: {
  progress: OnboardingProgress;
}) {
  const [dismissed, setDismissed] = useState(true);

  useEffect(() => {
    try {
      setDismissed(
        window.localStorage.getItem(STORAGE_KEY) === "1"
      );
    } catch {
      setDismissed(false);
    }
  }, []);

  const doneCount = STEPS.filter((s) => s.done(progress)).length;
  const allDone = doneCount === STEPS.length;

  const dismiss = () => {
    setDismissed(true);
    try {
      window.localStorage.setItem(STORAGE_KEY, "1");
    } catch {
      // localStorage unavailable, dismissal just lasts this visit.
    }
  };

  if (dismissed) return null;

  return (
    <AnimatePresence>
      <motion.section
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: -8 }}
        transition={{ duration: 0.25, ease: "easeOut" }}
        aria-label="Getting started"
        className="rounded-2xl border border-white/10 bg-white/[0.03] p-5 backdrop-blur-sm sm:p-6"
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="font-mono text-[10px] font-bold tracking-widest text-primary uppercase">
              Getting started
            </p>
            <h2 className="mt-1.5 text-lg font-bold tracking-tight">
              {allDone
                ? "You are up and running"
                : "Three steps to your first traced signup"}
            </h2>
          </div>
          <button
            type="button"
            onClick={dismiss}
            aria-label="Dismiss getting started"
            className="shrink-0 rounded-md border border-white/10 bg-white/5 px-2.5 py-1.5 text-xs text-white/60 transition-colors duration-200 hover:text-white"
          >
            Dismiss
          </button>
        </div>

        <div className="mt-4 h-1.5 overflow-hidden rounded-full bg-white/10">
          <motion.div
            className="h-full rounded-full bg-primary"
            initial={false}
            animate={{ width: `${(doneCount / STEPS.length) * 100}%` }}
            transition={{ duration: 0.25, ease: "easeOut" }}
          />
        </div>
        <p className="mt-2 font-mono text-xs text-white/50">
          {doneCount} of {STEPS.length} done
        </p>

        <ol className="mt-4 space-y-3">
          {STEPS.map((step, i) => {
            const done = step.done(progress);
            return (
              <li key={step.title} className="flex items-start gap-3">
                <span
                  className={cn(
                    "flex h-6 w-6 shrink-0 items-center justify-center rounded-full border font-mono text-xs font-bold transition-colors duration-200",
                    done
                      ? "border-primary bg-primary text-[#101010]"
                      : "border-white/20 bg-white/5 text-white/60"
                  )}
                  aria-hidden
                >
                  {done ? "✓" : i + 1}
                </span>
                <div className="min-w-0">
                  <p
                    className={cn(
                      "text-sm font-semibold",
                      done ? "text-white/50 line-through" : "text-white"
                    )}
                  >
                    {step.title}
                  </p>
                  <p className="mt-0.5 text-xs leading-relaxed text-white/50">
                    {step.detail}
                  </p>
                </div>
              </li>
            );
          })}
        </ol>
      </motion.section>
    </AnimatePresence>
  );
}
