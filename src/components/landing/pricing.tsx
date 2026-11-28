"use client";

import Link from "next/link";
import { motion, type Variants } from "motion/react";
import Container from "./container";
import Heading from "./heading";
import PixelMosaic from "@/components/pixel-mosaic";
import { cn } from "@/lib/utils";

/** Vengeance Pricing Section plan shape, simplified to two tiers. */
interface Plan {
  name: string;
  description: string;
  price: string;
  priceNote: string;
  cta: string;
  features: string[];
  accent?: boolean;
  featured?: boolean;
  badge?: string;
}

const PLANS: Plan[] = [
  {
    name: "Free",
    description: "Start tracking your first posts.",
    price: "$0",
    priceNote: "forever",
    cta: "Start free",
    features: [
      "15 tracked links",
      "1 link per post",
      "Plain list of signups by post",
      "Where did you hear about us field",
      "Unknown signups stay visible",
    ],
  },
  {
    name: "Pro",
    description: "For creators who post every day.",
    price: "$9",
    priceNote: "/mo flat",
    cta: "Go Pro",
    features: [
      "Unlimited tracked links",
      "Your own subdomain",
      "Signup ping per signup, email or Slack",
      "Everything in Free, unlimited",
    ],
    accent: true,
    featured: true,
    badge: "Most popular",
  },
];

function CheckMark({ dark }: { dark?: boolean }) {
  return (
    <svg
      viewBox="0 0 24 24"
      aria-hidden="true"
      className={cn("h-4 w-4 shrink-0", dark ? "text-[#101010]" : "text-primary")}
      fill="none"
      stroke="currentColor"
      strokeWidth="3"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M4 12.5l5 5L20 6.5" />
    </svg>
  );
}

export default function Pricing() {
  const containerVariants: Variants = {
    hidden: { opacity: 0 },
    visible: {
      opacity: 1,
      transition: { staggerChildren: 0.1, delayChildren: 0.2 },
    },
  };

  const itemVariants: Variants = {
    hidden: { opacity: 0, y: 16, filter: "blur(4px)" },
    visible: {
      opacity: 1,
      y: 0,
      filter: "blur(0px)",
      transition: { duration: 0.8, ease: [0.2, 0, 0, 1] },
    },
  };

  return (
    <section
      id="pricing"
      className="relative overflow-hidden bg-[#101010] py-24 font-mono md:py-32"
    >
      {/* Halftone texture + faint mosaic strip */}
      <div className="texture-halftone pointer-events-none absolute inset-0 opacity-60" />
      <PixelMosaic
        cols={36}
        rows={3}
        seed={21}
        className="pointer-events-none absolute inset-x-0 bottom-0 opacity-25 [mask-image:linear-gradient(to_top,black,transparent)]"
      />

      <Container className="relative z-10 mx-auto">
        <motion.div
          className="mb-16 flex flex-col items-start text-left md:items-center md:text-center"
          variants={containerVariants}
          initial="hidden"
          whileInView="visible"
          viewport={{ once: true, margin: "-100px" }}
        >
          <motion.div
            variants={itemVariants}
            className="mb-8 inline-flex items-center text-xs font-bold tracking-widest text-primary uppercase"
          >
            <span className="mr-3 opacity-70">{"//"}</span>
            PRICING
          </motion.div>
          <motion.div variants={itemVariants}>
            <Heading
              as="h2"
              variant="big"
              className="font-sans text-balance text-foreground"
            >
              Free to start, <span className="text-primary">$9 when it works</span>
            </Heading>
          </motion.div>
          <motion.p
            variants={itemVariants}
            className="mt-6 max-w-2xl text-sm tracking-widest text-white/50 uppercase"
          >
            Fifteen links free. Unlimited links, your own subdomain and a ping per
            signup for $9 a month flat.
          </motion.p>
        </motion.div>

        <motion.div
          className="mx-auto grid max-w-4xl grid-cols-1 gap-6 md:grid-cols-2"
          variants={containerVariants}
          initial="hidden"
          whileInView="visible"
          viewport={{ once: true, margin: "-50px" }}
        >
          {PLANS.map((plan) => (
            <motion.div key={plan.name} variants={itemVariants} className="h-full">
              <div
                className={cn(
                  "relative flex h-full flex-col p-8",
                  plan.featured
                    ? "glow-conic bg-primary text-[#101010] shadow-[0_0_48px_rgba(163,255,18,0.25)]"
                    : "border border-white/10 bg-black/40 backdrop-blur-md"
                )}
              >
                {plan.badge && (
                  <span className="absolute -top-3 left-8 bg-[#101010] px-3 py-1 font-mono text-[10px] font-bold tracking-widest text-primary uppercase">
                    {plan.badge}
                  </span>
                )}

                <h3
                  className={cn(
                    "text-xl font-bold tracking-widest uppercase",
                    plan.featured ? "text-[#101010]" : "text-foreground"
                  )}
                >
                  {plan.name}
                </h3>
                <p
                  className={cn(
                    "mt-2 text-sm leading-relaxed",
                    plan.featured ? "text-[#101010]/70" : "text-white/50"
                  )}
                >
                  {plan.description}
                </p>

                <div className="mt-6 flex items-baseline gap-2">
                  <span className="font-sans text-5xl font-bold tracking-tight tabular-nums">
                    {plan.price}
                  </span>
                  <span
                    className={cn(
                      "font-mono text-xs tracking-widest uppercase",
                      plan.featured ? "text-[#101010]/60" : "text-white/40"
                    )}
                  >
                    {plan.priceNote}
                  </span>
                </div>

                <ul className="mt-8 flex flex-col gap-3">
                  {plan.features.map((feature) => (
                    <li key={feature} className="flex items-start gap-3 text-sm">
                      <CheckMark dark={plan.featured} />
                      <span
                        className={plan.featured ? "text-[#101010]/85" : "text-white/70"}
                      >
                        {feature}
                      </span>
                    </li>
                  ))}
                </ul>

                <Link
                  href="/signup"
                  className={cn(
                    "mt-10 inline-flex w-full items-center justify-center px-8 py-3.5 font-mono text-xs font-bold tracking-widest uppercase transition-all duration-200 active:scale-[0.97]",
                    plan.featured
                      ? "bg-[#101010] text-primary hover:bg-[#101010]/90"
                      : "bg-primary text-[#101010] hover:bg-primary/90"
                  )}
                >
                  {plan.cta}
                </Link>
              </div>
            </motion.div>
          ))}
        </motion.div>

        <motion.p
          variants={containerVariants}
          initial="hidden"
          whileInView="visible"
          viewport={{ once: true }}
          className="mt-10 text-center font-mono text-xs tracking-widest text-white/40 uppercase"
        >
          No credit card needed.
        </motion.p>
      </Container>
    </section>
  );
}
