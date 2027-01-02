"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import { CheckmarkCircle01Icon } from "hugeicons-react";
import RegionSelector from "@/components/subscribe/RegionSelector";
import {
  REGION_STORAGE_KEY,
  getRegion,
  isRegionId,
  type RegionId,
} from "@/lib/regions";
import { FREE_LINK_LIMIT } from "@/lib/types";
import { usePageReady } from "@/components/dashboard/page-ready";

const FREE_FEATURES = [
  `${FREE_LINK_LIMIT} short links, free forever`,
  "Signups grouped by post",
  "Clicks per link",
  "Link-source signups only",
  "One link per post, one script to install",
];

const PRO_FEATURES = [
  "Unlimited short links",
  "Everything in Free",
  "Unlimited signups",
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
  price: React.ReactNode;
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
  const [regionId, setRegionId] = useState<RegionId>("us");

  // No fetch to wait for; release the shell skeleton on mount.
  usePageReady(true);

  // Load the saved region on mount (client-only, so the first render
  // matches the server and there is no hydration mismatch).
  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(REGION_STORAGE_KEY);
      if (isRegionId(saved)) setRegionId(saved);
    } catch {
      // Storage unavailable; stay on the default region.
    }
  }, []);

  const handleSelectRegion = (id: RegionId) => {
    setRegionId(id);
    try {
      window.localStorage.setItem(REGION_STORAGE_KEY, id);
    } catch {
      // Persistence is best-effort.
    }
  };

  const region = getRegion(regionId);

  return (
    <>
      <div className="mb-6">
        <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">Subscribe</h1>
        <p className="mt-1 text-sm text-white/50">
          Free while you are small. Pro when your posts start bringing
          signups every week.
        </p>
      </div>

      <div className="mb-6 max-w-md">
        <p className="font-mono text-[10px] font-bold tracking-widest text-white/40 uppercase">
          Your region
        </p>
        <p className="mt-1 text-sm text-white/50">
          Prices are shown in your currency. Pick your region below.
        </p>
        <div className="mt-3">
          <RegionSelector selectedId={regionId} onSelect={handleSelectRegion} />
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 max-md:mx-auto max-md:max-w-xl md:grid-cols-2">
        {/* Free card is desktop-only; phone shows Pro + Continue with Free. */}
        <div className="max-md:hidden">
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
        </div>
        <PlanCard
          name="Pro"
          price={
            <motion.span
              key={region.id}
              initial={{ opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.2, ease: "easeOut" }}
              className="inline-block"
            >
              {region.price}
            </motion.span>
          }
          blurb="For creators who post every week and want every signup traced."
          features={PRO_FEATURES}
          featured
          delay={0.05}
          cta={
            <div>
              <div className="flex flex-col gap-2 sm:flex-row">
                <button
                  type="button"
                  disabled
                  className="flex-1 cursor-not-allowed whitespace-nowrap rounded-lg bg-primary px-4 py-3 font-mono text-[11px] font-bold tracking-widest text-[#101010] uppercase opacity-40 md:w-full md:px-6 md:text-xs"
                >
                  Pro checkout coming soon
                </button>
                <Link
                  href="/dashboard"
                  className="flex-1 whitespace-nowrap rounded-lg border border-white/15 bg-white/5 px-4 py-3 text-center font-mono text-[11px] font-bold tracking-widest text-white uppercase transition-all duration-200 hover:border-primary/50 hover:text-primary active:scale-[0.98] md:hidden"
                >
                  Continue with Free
                </Link>
              </div>
              <p className="mt-2 text-center text-xs leading-relaxed text-white/50">
                Pro checkout is not live yet, so there is nothing to pay
                here. When it opens, it will be {region.price} a month, flat.
              </p>
            </div>
          }
        />
      </div>

      <p className="mt-8 text-center text-xs leading-relaxed text-white/40">
        Prices include any tax that applies. Read our{" "}
        <Link href="/payment-terms" className="text-white/70 underline underline-offset-2 hover:text-white">
          Payment &amp; Billing Terms
        </Link>
        ,{" "}
        <Link href="/refund" className="text-white/70 underline underline-offset-2 hover:text-white">
          Refund &amp; Cancellation Policy
        </Link>
        ,{" "}
        <Link href="/subscription-policy" className="text-white/70 underline underline-offset-2 hover:text-white">
          Subscription &amp; Auto-Renewal Policy
        </Link>
        ,{" "}
        <Link href="/taxes" className="text-white/70 underline underline-offset-2 hover:text-white">
          Taxes &amp; Extra Fees
        </Link>{" "}
        and{" "}
        <Link href="/chargebacks" className="text-white/70 underline underline-offset-2 hover:text-white">
          Chargebacks &amp; Failed Payments Policy
        </Link>
        .
      </p>
    </>
  );
}
