"use client";

import { useState } from "react";
import { motion, type Variants } from "motion/react";
import Heading from "./heading";
import Container from "./container";
import { cn } from "@/lib/utils";

function ComponentCard({
  title,
  variants,
  className,
  innerClassName,
  children,
}: {
  title: string;
  variants: Variants;
  className?: string;
  innerClassName?: string;
  children: React.ReactNode;
}) {
  return (
    <motion.div
      variants={variants}
      className={cn(
        "h-full w-full relative border border-white/10 bg-black/40 backdrop-blur-md group hover:bg-white/2 transition-colors duration-300",
        className
      )}
    >
      {/* Corner Accents */}
      <div className="absolute top-0 left-0 w-2 h-2 border-t border-l border-white/40"></div>
      <div className="absolute top-0 right-0 w-2 h-2 border-t border-r border-white/40"></div>
      <div className="absolute bottom-0 left-0 w-2 h-2 border-b border-l border-white/40"></div>
      <div className="absolute bottom-0 right-0 w-2 h-2 border-b border-r border-white/40"></div>

      <div className="w-full h-full flex flex-col items-center justify-center p-6 relative overflow-hidden text-center">
        <div className="absolute top-6 left-6 z-10">
          <span className="text-white/40 text-[10px] font-mono uppercase tracking-widest group-hover:text-white/80 transition-colors">
            {title}
          </span>
        </div>
        <div className={cn("scale-[0.9] origin-center flex justify-center w-full mt-6", innerClassName)}>
          {children}
        </div>
      </div>
    </motion.div>
  );
}

/* ---------- Widget: tracking toggle ---------- */

function TrackToggle() {
  const [on, setOn] = useState(true);
  return (
    <div className="flex flex-col items-center gap-3">
      <button
        onClick={() => setOn(!on)}
        role="switch"
        aria-checked={on}
        aria-label="Track Reel 14"
        className={cn(
          "relative h-7 w-14 rounded-full border transition-colors",
          on ? "border-primary/60 bg-primary/20" : "border-white/20 bg-white/5"
        )}
      >
        <motion.span
          layout
          transition={{ type: "spring", stiffness: 500, damping: 30 }}
          className={cn(
            "absolute top-1 h-5 w-5 rounded-full",
            on ? "right-1 bg-primary" : "left-1 bg-white/40"
          )}
        />
      </button>
      <span className="font-mono text-xs font-bold tracking-widest text-white/80 uppercase">
        Track Reel 14
      </span>
      <span className="font-mono text-[10px] tracking-widest text-white/40 uppercase">
        {on ? "Tracking on: 6 signups so far" : "Tracking off"}
      </span>
    </div>
  );
}

/* ---------- Widget: time tabs ---------- */

const TIME_RANGES = [
  { id: "today", label: "Today", signups: 3 },
  { id: "week", label: "This week", signups: 18 },
  { id: "all", label: "All time", signups: 124 },
] as const;

function TimeTabs() {
  const [active, setActive] = useState<(typeof TIME_RANGES)[number]>(TIME_RANGES[1]);
  return (
    <div className="flex flex-col items-center gap-4">
      <div className="flex border border-white/10">
        {TIME_RANGES.map((range) => (
          <button
            key={range.id}
            onClick={() => setActive(range)}
            className={cn(
              "px-4 py-2 font-mono text-xs font-bold tracking-widest uppercase transition-colors",
              active.id === range.id
                ? "bg-primary text-[#101010]"
                : "text-white/50 hover:text-white"
            )}
          >
            {range.label}
          </button>
        ))}
      </div>
      <span className="font-mono text-4xl font-bold tabular-nums">
        {active.signups}{" "}
        <span className="text-base text-white/50">signups</span>
      </span>
    </div>
  );
}

/* ---------- Widget: post checklist ---------- */

const CHECKLIST_POSTS = ["Reel 14", "Post 22", "Reddit thread", "Short 7"];

function PostChecklist() {
  const [checked, setChecked] = useState<string[]>(["Reel 14", "Post 22"]);
  const toggle = (name: string) =>
    setChecked((prev) =>
      prev.includes(name) ? prev.filter((n) => n !== name) : [...prev, name]
    );
  return (
    <div className="flex w-full max-w-xs flex-col gap-2">
      {CHECKLIST_POSTS.map((name) => {
        const isChecked = checked.includes(name);
        return (
          <button
            key={name}
            onClick={() => toggle(name)}
            className={cn(
              "flex items-center gap-3 border px-4 py-2.5 text-left font-mono text-xs tracking-wider transition-colors",
              isChecked
                ? "border-primary/40 bg-primary/5 text-white"
                : "border-white/10 bg-white/2 text-white/50 hover:text-white"
            )}
          >
            <span
              className={cn(
                "flex h-4 w-4 shrink-0 items-center justify-center border",
                isChecked ? "border-primary bg-primary text-[#101010]" : "border-white/30"
              )}
            >
              {isChecked && (
                <svg viewBox="0 0 12 12" className="h-3 w-3" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M2 6.5 4.5 9 10 3" />
                </svg>
              )}
            </span>
            {name}
            <span className="ml-auto text-[10px] tracking-widest text-white/40 uppercase">
              {isChecked ? "Tracked" : "Off"}
            </span>
          </button>
        );
      })}
    </div>
  );
}

/* ---------- Widget: breadcrumb ---------- */

function BreadcrumbTrail() {
  return (
    <div className="flex flex-col items-center gap-3">
      <div className="flex flex-wrap items-center justify-center gap-2 font-mono text-xs tracking-wider">
        <span className="text-white/40">Dashboard</span>
        <span className="text-white/20">/</span>
        <span className="text-white/40">Links</span>
        <span className="text-white/20">/</span>
        <span className="font-bold text-primary">Reel 14</span>
      </div>
      <p className="font-mono text-[10px] tracking-widest text-white/40 uppercase">
        You always know where a signup came from.
      </p>
    </div>
  );
}

/* ---------- Section ---------- */

export default function ComponentsBento() {
  const containerVariants: Variants = {
    hidden: { opacity: 0 },
    visible: {
      opacity: 1,
      transition: {
        staggerChildren: 0.1,
        delayChildren: 0.2,
      },
    },
  };

  const itemVariants: Variants = {
    hidden: { opacity: 0, y: 16 },
    visible: {
      opacity: 1,
      y: 0,
      transition: { duration: 0.8, ease: [0.2, 0, 0, 1] },
    },
  };

  return (
    <section className="py-24 md:py-32 relative overflow-hidden bg-[#101010] font-mono">
      {/* Decorative Technical Borders */}
      <div className="hidden lg:block absolute top-0 left-0 w-full border-t border-white/5" />
      <div className="hidden lg:block absolute bottom-0 left-0 w-full border-b border-white/5" />

      <Container className="relative z-10 mx-auto">
        <motion.div
          className="mb-12 flex flex-col items-start md:items-end text-left md:text-right"
          variants={containerVariants}
          initial="hidden"
          whileInView="visible"
          viewport={{ once: true, margin: "-100px" }}
        >
          <motion.div
            variants={itemVariants}
            className="inline-flex items-center text-xs font-bold text-primary mb-8 tracking-widest uppercase"
          >
            <span className="mr-3 opacity-70 block md:hidden">{"//"}</span>
            THE TOOLKIT
            <span className="ml-3 opacity-70 hidden md:block">{"//"}</span>
          </motion.div>
          <motion.div variants={itemVariants}>
            <Heading
              as="h2"
              variant="big"
              className="text-balance text-foreground font-sans text-left md:text-right"
            >
              Small pieces, <span className="text-primary">one answer</span>
            </Heading>
          </motion.div>
          <motion.p
            variants={itemVariants}
            className="mt-6 text-sm text-white/50 text-pretty max-w-lg font-mono uppercase tracking-widest leading-relaxed text-left md:text-right"
          >
            No analytics suite. Four small controls that answer one question:
            which post brought this signup?
          </motion.p>
        </motion.div>

        <motion.div
          className="grid grid-cols-1 md:grid-cols-2 gap-6 auto-rows-[240px]"
          variants={containerVariants}
          initial="hidden"
          whileInView="visible"
          viewport={{ once: true, margin: "-50px" }}
        >
          {/* Top Left - Time Tabs */}
          <ComponentCard title="[ TIME ]" variants={itemVariants} className="md:col-span-1">
            <TimeTabs />
          </ComponentCard>

          {/* Top Right - Track Toggle */}
          <ComponentCard title="[ TRACK ]" variants={itemVariants} className="md:col-span-1">
            <TrackToggle />
          </ComponentCard>

          {/* Bottom Left - Checklist */}
          <ComponentCard title="[ POSTS ]" variants={itemVariants} className="md:col-span-1">
            <PostChecklist />
          </ComponentCard>

          {/* Bottom Right - Breadcrumb */}
          <ComponentCard title="[ WHERE ]" variants={itemVariants} className="md:col-span-1">
            <BreadcrumbTrail />
          </ComponentCard>
        </motion.div>
      </Container>
    </section>
  );
}
