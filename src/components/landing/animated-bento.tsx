"use client";

import { useState, useEffect } from "react";
import { motion, AnimatePresence, type Variants } from "motion/react";
import Heading from "./heading";
import Container from "./container";
import { cn } from "@/lib/utils";

/* ---------- Shared card shell (template animation, kept) ---------- */

function FeatureCard({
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

      <div className="w-full h-full flex flex-col items-center justify-center p-6 relative overflow-hidden">
        <div className="absolute top-6 left-6 z-10">
          <span className="text-white/40 text-[10px] font-mono uppercase tracking-widest group-hover:text-white/80 transition-colors">
            {title}
          </span>
        </div>
        <div className={cn("origin-center flex justify-center w-full", innerClassName)}>
          {children}
        </div>
      </div>
    </motion.div>
  );
}

/* ---------- Widget 1: pick a post, get its link ---------- */

const CHANNELS = [
  { id: "reel", label: "Instagram reel", color: "#E1306C", slug: "reel-14" },
  { id: "x", label: "X post", color: "#ffffff", slug: "post-22" },
  { id: "reddit", label: "Reddit thread", color: "#FF4500", slug: "thread-7" },
  { id: "youtube", label: "YouTube short", color: "#FF0000", slug: "short-7" },
] as const;

type Channel = (typeof CHANNELS)[number];

function SelectPostSource({
  selected,
  onSelect,
}: {
  selected: Channel;
  onSelect: (channel: Channel) => void;
}) {
  const [copied, setCopied] = useState(false);
  const link = `Sample link: /r/${selected.slug}`;

  const copy = async () => {
    try {
      /* Preview only: never copy a sample link as if it were real. */
    } catch {
      // clipboard unavailable, link is still shown below
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="flex w-full max-w-md flex-col gap-4">
      <div className="flex flex-wrap justify-center gap-2">
        {CHANNELS.map((ch) => (
          <button
            key={ch.id}
            onClick={() => {
              onSelect(ch);
              setCopied(false);
            }}
            className={cn(
              "flex items-center gap-2 border px-3 py-2 font-mono text-xs font-bold tracking-wider uppercase transition-all active:scale-[0.97]",
              selected.id === ch.id
                ? "border-primary/60 bg-primary/10 text-white"
                : "border-white/10 bg-white/2 text-white/50 hover:text-white"
            )}
          >
            <span
              className="h-2 w-2 rounded-full"
              style={{ background: ch.color }}
            />
            {ch.label}
          </button>
        ))}
      </div>
      <div className="flex items-center gap-2 border border-white/10 bg-black/60 px-4 py-3">
        <span className="flex-1 truncate font-mono text-sm text-white/90">{link}</span>
        <button
          onClick={copy}
          className="shrink-0 bg-primary px-3 py-1.5 font-mono text-[10px] font-bold tracking-widest text-[#101010] uppercase transition-colors hover:bg-primary/90 active:scale-[0.97]"
        >
          {copied ? "Sample only" : "Preview"}
        </button>
      </div>
      <p className="text-center font-mono text-[10px] tracking-widest text-white/40 uppercase">
        Sample data. Put your real link where it is clickable: bio, story sticker, DM.
      </p>
    </div>
  );
}

/* ---------- Widget 2: create link button that morphs ---------- */

function CreateLinkButton({ slug }: { slug: string }) {
  const [phase, setPhase] = useState<"idle" | "creating" | "done">("idle");
  const [copiedSlug, setCopiedSlug] = useState<string | null>(null);
  const copied = copiedSlug === slug;
  const link = `Sample link: /r/${slug}`;

  const create = () => {
    if (phase !== "idle") return;
    setPhase("creating");
    setTimeout(() => setPhase("done"), 900);
  };

  const copy = async () => {
    try {
      /* Preview only: never copy a sample link as if it were real. */
    } catch {
      // clipboard unavailable
    }
    setCopiedSlug(slug);
    setTimeout(() => setCopiedSlug(null), 2000);
  };

  return (
    <div className="flex w-full flex-col items-center gap-3">
      <motion.button
        onClick={create}
        layout
        className={cn(
          "flex items-center justify-center gap-2 px-6 py-3 font-mono text-xs font-bold tracking-widest uppercase transition-all active:scale-[0.97]",
          phase === "done"
            ? "border border-primary/60 bg-primary/10 text-primary"
            : "bg-primary text-[#101010] hover:bg-primary/90"
        )}
      >
        <AnimatePresence mode="wait">
          {phase === "idle" && (
            <motion.span
              key="idle"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
            >
              Create link
            </motion.span>
          )}
          {phase === "creating" && (
            <motion.span
              key="creating"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="flex items-center gap-2"
            >
              <span aria-hidden="true" className="flex gap-1">
                {[0, 1, 2].map((i) => (
                  <motion.span
                    key={i}
                    className="h-1.5 w-1.5 rounded-full bg-[#101010]"
                    animate={{ opacity: [0.25, 1, 0.25], y: [0, -2, 0] }}
                    transition={{ duration: 0.7, repeat: Infinity, delay: i * 0.15 }}
                  />
                ))}
              </span>
              Creating
            </motion.span>
          )}
          {phase === "done" && (
            <motion.span
              key="done"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
            >
              Link ready
            </motion.span>
          )}
        </AnimatePresence>
      </motion.button>

      <AnimatePresence>
        {phase === "done" && (
          <motion.button
            key="copy"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            onClick={copy}
            className="border border-white/10 bg-black/60 px-4 py-2 font-mono text-xs text-white/80 hover:text-white"
          >
            {copied ? "Sample only, not a real link" : link}
          </motion.button>
        )}
      </AnimatePresence>

      <p className="font-mono text-[10px] tracking-widest text-white/40 uppercase">
        {phase === "done" ? "Sample only. Sign up to create a real link." : "Preview only."}
      </p>
    </div>
  );
}

/* ---------- Widget 3: signup dial ---------- */

function SignupDial() {
  const [value, setValue] = useState(15);
  const max = 50;
  const radius = 80;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (value / max) * circumference;

  return (
    <div className="flex flex-col items-center gap-4">
      <div className="relative h-[190px] w-[190px]">
        <svg viewBox="0 0 200 200" className="h-full w-full -rotate-90">
          <circle
            cx="100"
            cy="100"
            r={radius}
            fill="none"
            stroke="rgba(255,255,255,0.08)"
            strokeWidth="6"
          />
          <motion.circle
            cx="100"
            cy="100"
            r={radius}
            fill="none"
            stroke="#a3ff12"
            strokeWidth="6"
            strokeLinecap="round"
            strokeDasharray={circumference}
            animate={{ strokeDashoffset: offset }}
            transition={{ duration: 0.6, ease: "easeOut" }}
            style={{ filter: "drop-shadow(0 0 6px rgba(163,255,18,0.6))" }}
          />
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <span className="font-mono text-5xl font-bold tabular-nums">{value}</span>
          <span className="mt-1 font-mono text-[10px] tracking-widest text-white/40 uppercase">
            Signups this week (sample)
          </span>
        </div>
      </div>
      <input
        type="range"
        min={0}
        max={max}
        value={value}
        onChange={(e) => setValue(Number(e.target.value))}
        className="w-48 accent-[#a3ff12]"
        aria-label="Signups this week (sample)"
      />
      <p className="font-mono text-[10px] tracking-widest text-white/40 uppercase">
        Drag it. That is the whole dashboard.
      </p>
    </div>
  );
}

/* ---------- Widget 4: post carousel ---------- */

const POSTS = [
  { name: "Reel 14", channel: "Instagram", signups: 6, clicks: 84 },
  { name: "Post 22", channel: "X", signups: 4, clicks: 61 },
  { name: "Reddit thread", channel: "Reddit", signups: 3, clicks: 47 },
  { name: "Short 7", channel: "YouTube", signups: 2, clicks: 39 },
];

function PostCarousel() {
  const [index, setIndex] = useState(0);

  useEffect(() => {
    const interval = setInterval(() => {
      setIndex((prev) => (prev + 1) % POSTS.length);
    }, 3000);
    return () => clearInterval(interval);
  }, []);

  const post = POSTS[index];

  return (
    <div className="flex w-full max-w-sm flex-col items-center gap-4">
      <div className="relative w-full overflow-hidden border border-white/10 bg-black/60 p-6">
        <AnimatePresence mode="wait">
          <motion.div
            key={index}
            initial={{ opacity: 0, x: 24 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -24 }}
            transition={{ duration: 0.3, ease: "easeOut" }}
            className="flex flex-col items-center gap-2 text-center"
          >
            <span className="font-mono text-[10px] tracking-widest text-white/40 uppercase">
              {post.channel}
            </span>
            <span className="text-xl font-bold tracking-tight">{post.name}</span>
            <span className="font-mono text-4xl font-bold text-primary tabular-nums">
              {post.signups} <span className="text-base text-white/60">signups</span>
            </span>
            <span className="font-mono text-xs text-white/40 tabular-nums">
              {post.clicks} clicks
            </span>
          </motion.div>
        </AnimatePresence>
      </div>
      <div className="flex items-center gap-3">
        <button
          onClick={() => setIndex((index - 1 + POSTS.length) % POSTS.length)}
          className="flex h-8 w-8 items-center justify-center border border-white/10 text-white/60 hover:text-white"
          aria-label="Previous post"
        >
          ←
        </button>
        <div className="flex gap-1.5">
          {POSTS.map((_, i) => (
            <button
              key={i}
              onClick={() => setIndex(i)}
              aria-label={`Go to post ${i + 1}`}
              className={cn(
                "h-1.5 transition-all",
                i === index ? "w-6 bg-primary" : "w-1.5 bg-white/20"
              )}
            />
          ))}
        </div>
        <button
          onClick={() => setIndex((index + 1) % POSTS.length)}
          className="flex h-8 w-8 items-center justify-center border border-white/10 text-white/60 hover:text-white"
          aria-label="Next post"
        >
          →
        </button>
      </div>
    </div>
  );
}

/* ---------- Section ---------- */

export default function AnimatedBento() {
  const [selectedChannel, setSelectedChannel] = useState<Channel>(CHANNELS[0]);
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

      <Container className="relative z-10 mx-auto">
        <motion.div
          className="mb-12 flex flex-col items-start md:items-center text-left md:text-center"
          variants={containerVariants}
          initial="hidden"
          whileInView="visible"
          viewport={{ once: true, margin: "-100px" }}
        >
          <motion.div
            variants={itemVariants}
            className="inline-flex items-center text-xs font-bold text-primary mb-8 tracking-widest uppercase"
          >
            <span className="mr-3 opacity-70">{"//"}</span>
            INTERACTIVE PREVIEW
          </motion.div>
          <motion.div variants={itemVariants}>
            <Heading as="h2" variant="big" className="text-balance text-foreground font-sans">
              Try it before <span className="text-primary">you sign up</span>
            </Heading>
          </motion.div>
          <motion.p
            variants={itemVariants}
            className="mt-6 text-sm text-white/50 text-pretty max-w-2xl font-mono uppercase tracking-widest"
          >
            Interactive preview with sample data. Pick a post and see how a
            tracked link would look.
          </motion.p>
        </motion.div>

        <motion.div
          className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 auto-rows-[420px]"
          variants={containerVariants}
          initial="hidden"
          whileInView="visible"
        >
          {/* Top Left */}
          <FeatureCard
            title="[ PICK A POST ]"
            variants={itemVariants}
            className="md:col-span-1 lg:col-span-2"
            innerClassName="scale-[0.8] md:scale-[0.9] mt-6"
          >
            <SelectPostSource
              selected={selectedChannel}
              onSelect={setSelectedChannel}
            />
          </FeatureCard>

          {/* Top Right */}
          <FeatureCard
            title="[ CREATE LINK ]"
            variants={itemVariants}
            className="md:col-span-1"
            innerClassName="scale-[0.8] mt-6"
          >
            <CreateLinkButton slug={selectedChannel.slug} />
          </FeatureCard>

          {/* Bottom Left - Dial */}
          <FeatureCard
            title="[ SIGNUPS DIAL ]"
            variants={itemVariants}
            className="md:col-span-1"
            innerClassName="scale-[0.8] md:scale-[0.9] mt-6"
          >
            <SignupDial />
          </FeatureCard>

          {/* Bottom Middle - The label text card (hidden below lg) */}
          <motion.div
            key="card-100"
            variants={itemVariants}
            className="hidden lg:block lg:col-span-1 h-full w-full relative border border-primary/20 bg-primary/5 backdrop-blur-sm group"
          >
            {/* Corner Accents - Primary Colored */}
            <div className="absolute top-0 left-0 w-2 h-2 border-t border-l border-primary"></div>
            <div className="absolute top-0 right-0 w-2 h-2 border-t border-r border-primary"></div>
            <div className="absolute bottom-0 left-0 w-2 h-2 border-b border-l border-primary"></div>
            <div className="absolute bottom-0 right-0 w-2 h-2 border-b border-r border-primary"></div>

            <div className="w-full h-full flex flex-col items-center justify-center p-6 relative overflow-hidden">
              {/* Decorative background grid */}
              <div className="absolute inset-0 bg-[radial-gradient(circle_at_center,rgba(163,255,18,0.1)_1px,transparent_1px)] bg-size-[12px_12px] opacity-20 group-hover:opacity-40 transition-opacity duration-500"></div>

              <div className="relative z-10 flex flex-col items-center text-center">
                <div className="text-5xl lg:text-6xl font-bold text-foreground tracking-tighter tabular-nums mb-3 font-mono">
                  64
                </div>
                <div className="text-primary font-bold tracking-widest uppercase text-xs">
                  Indie Hackers picks
                </div>
              </div>
            </div>
          </motion.div>

          {/* Bottom Right - Carousel */}
          <FeatureCard
            title="[ TOP POSTS ]"
            variants={itemVariants}
            className="md:col-span-1 lg:col-span-1"
            innerClassName="scale-[0.8] mt-6"
          >
            <PostCarousel />
          </FeatureCard>
        </motion.div>
      </Container>
    </section>
  );
}
