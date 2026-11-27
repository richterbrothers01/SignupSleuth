"use client";

import Link from "next/link";
import { motion } from "framer-motion";
import { CheckmarkCircle01Icon } from "hugeicons-react";
import DashboardShell from "@/components/dashboard/DashboardShell";
import { FREE_LINK_LIMIT } from "@/lib/types";

const FREE_FEATURES = [
  `${FREE_LINK_LIMIT} short links, free forever`,
  "Signups grouped by post",
  "Clicks per link",
  "Unknown signups stay visible",
  "One link per post, no install",
];

const PRO_FEATURES = [
  "Unlimited short links",
  "Everything in Free",
  "Your own subdomain for links",
  "Ping per signup, by email or Slack",
  "Per-link analytics",
];

function PlanCard({
  name,
  price,
  blurb,
  features,
  cta,
  featured,
  delay,
}: {
  name: string;
  price: string;
  blurb: string;
  features: string[];
  cta: React.ReactNode;
  featured?: boolean;
  delay: number;
}) {
  return (
    <motion.section
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25, delay, ease: "easeOut" }}
      aria-label={`${name} plan`}
      className={`rounded-2xl border p-5 backdrop-blur-sm sm:p-6 ${
        featured
          ? "border-primary/50 bg-primary/5"
          : "border-white/10 bg-white/[0.03]"
      }`}
    >
      <p className="font-mono text-[10px] font-bold tracking-widest text-white/40 uppercase">
        {name}
      </p>
      <p className="mt-2 text-3xl font-bold tracking-tight">
        {price}
        {name === "Pro" && (
          <span className="ml-1 text-base font-medium text-white/50">/ month</span>
        )}
      </p>
      <p className="mt-2 text-sm leading-relaxed text-white/50">{blurb}</p>
      <ul className="mt-5 space-y-2.5">
        {features.map((f) => (
          <li key={f} className="flex items-start gap-2.5 text-sm text-white/80">
            <CheckmarkCircle01Icon className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
            {f}
          </li>
        ))}
      </ul>
      <div className="mt-6">{cta}</div>
    </motion.section>
  );
}

export default function SubscribePage() {
  return (
    <DashboardShell active="subscribe">
      <div className="mb-6">
        <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">Subscribe</h1>
        <p className="mt-1 text-sm text-white/50">
          Free while you are small. Pro when your posts start bringing
          signups every week.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <PlanCard
          name="Free"
          price="$0"
          blurb="For trying it out on your first posts."
          features={FREE_FEATURES}
          delay={0}
          cta={
            <Link
              href="/dashboard"
              className="block rounded-lg border border-white/10 bg-white/5 px-6 py-3 text-center font-mono text-xs font-bold tracking-widest text-white uppercase transition-all duration-200 hover:border-white/25 active:scale-[0.98]"
            >
              You are on Free
            </Link>
          }
        />
        <PlanCard
          name="Pro"
          price="$9"
          blurb="For creators who post every week and want every signup traced."
          features={PRO_FEATURES}
          featured
          delay={0.05}
          cta={
            <div>
              <button
                type="button"
                disabled
                className="w-full cursor-not-allowed rounded-lg bg-primary px-6 py-3 font-mono text-xs font-bold tracking-widest text-[#101010] uppercase opacity-40"
              >
                Pro checkout coming soon
              </button>
              <p className="mt-2 text-center text-xs leading-relaxed text-white/50">
                Pro checkout is not live yet, so there is nothing to pay
                here. When it opens, it will be $9 a month, flat.
              </p>
            </div>
          }
        />
      </div>
    </DashboardShell>
  );
}
