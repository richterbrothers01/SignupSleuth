"use client";

import { ArrowUpRight01Icon } from "hugeicons-react";
import Container from "./container";
import Heading from "./heading";
import SubHeading from "./subheading";
import { loadB64Asset } from "@/lib/loadB64";
import { motion, type Variants, AnimatePresence } from "motion/react";
import Link from "next/link";
import { useEffect, useState } from "react";

const ROTATING_WORDS = ["reel", "post", "thread", "short"] as const;

const TOP_POSTS = [
  { name: "Reel 14", signups: 6, clicks: 84, width: "100%" },
  { name: "Post 22", signups: 4, clicks: 61, width: "66%" },
  { name: "Reddit thread", signups: 3, clicks: 47, width: "50%" },
  { name: "Short 7", signups: 2, clicks: 39, width: "33%" },
];

/** The user's real mosaic image (same asset as the auth art panel),
    decoded to a blob URL, or null while loading. */
function useMosaicUrl(): string | null {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    let alive = true;
    let objectUrl: string | null = null;
    loadB64Asset("/auth-mosaic.webp.b64", "image/webp")
      .then((u) => {
        if (!alive) return;
        objectUrl = u;
        setUrl(u);
      })
      .catch(() => {
        // No texture strip until it loads; the hero still renders.
      });
    return () => {
      alive = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, []);
  return url;
}

function DashboardMockup() {
  return (
    <div className="w-full border border-white/10 bg-black/60 backdrop-blur-md text-left shadow-2xl">
      {/* Browser chrome */}
      <div className="flex h-11 items-center gap-3 border-b border-white/10 bg-white/5 px-4">
        <div className="flex gap-2">
          <div className="h-2 w-2 bg-white/20" />
          <div className="h-2 w-2 bg-white/20" />
          <div className="h-2 w-2 bg-primary/80" />
        </div>
        <div className="mx-auto w-full max-w-[280px] border border-white/10 px-3 py-1 text-center font-mono text-[10px] tracking-widest text-white/50 uppercase truncate">
          app.signupsleuth.com
        </div>
        <div className="w-6" />
      </div>

      {/* Dashboard body */}
      <div className="p-5 md:p-6">
        <div className="mb-5 flex items-end justify-between">
          <div>
            <div className="font-mono text-[10px] tracking-widest text-white/40 uppercase">
              This week
            </div>
            <div className="mt-1 font-mono text-3xl font-bold tabular-nums md:text-4xl">
              18 <span className="text-lg text-white/50">signups</span>
            </div>
          </div>
          <div className="text-right">
            <div className="font-mono text-[10px] tracking-widest text-white/40 uppercase">
              Clicks
            </div>
            <div className="mt-1 font-mono text-2xl font-bold tabular-nums text-white/80">
              231
            </div>
          </div>
        </div>

        <div className="flex flex-col gap-3">
          {TOP_POSTS.map((post, i) => (
            <div key={post.name} className="flex items-center gap-3">
              <span className="w-24 shrink-0 truncate font-mono text-xs text-white/70 md:w-28">
                {post.name}
              </span>
              <div className="h-6 flex-1 bg-white/5">
                <motion.div
                  className="h-full bg-primary/80"
                  initial={{ width: 0 }}
                  whileInView={{ width: post.width }}
                  viewport={{ once: true }}
                  transition={{ duration: 1, delay: 0.4 + i * 0.15, ease: "easeOut" }}
                />
              </div>
              {/* Label lives outside the bar: narrow bars (33%/50%) could
                  never fit "N signups" inside, so it wrapped or got cut. */}
              <span className="w-[68px] shrink-0 font-mono text-[10px] font-bold whitespace-nowrap text-primary">
                {post.signups} signups
              </span>
              <span className="w-14 shrink-0 text-right font-mono text-[10px] text-white/40 tabular-nums">
                {post.clicks} clicks
              </span>
            </div>
          ))}
        </div>

        <div className="mt-5 border-t border-white/5 pt-4 font-mono text-[10px] tracking-widest text-white/40 uppercase">
          3 signups came from the “where did you hear about us” field. Links
          missed them.
        </div>
      </div>
    </div>
  );
}

export default function Hero() {
  const mosaicUrl = useMosaicUrl();
  const [wordIndex, setWordIndex] = useState(0);

  useEffect(() => {
    const interval = setInterval(() => {
      setWordIndex((prev) => (prev + 1) % ROTATING_WORDS.length);
    }, 2800);
    return () => clearInterval(interval);
  }, []);

  // Entrance kept fast on purpose: every entrance animation is 300ms or
  // less with no start delay, so the headline is visible on first paint
  // instead of sitting blank while the page hydrates.
  const containerVariants: Variants = {
    hidden: { opacity: 0 },
    visible: {
      opacity: 1,
      transition: {
        staggerChildren: 0.05,
        delayChildren: 0,
      },
    },
  };

  const itemVariants: Variants = {
    hidden: { opacity: 0, y: 20 },
    visible: {
      opacity: 1,
      y: 0,
      transition: { duration: 0.3, ease: [0.16, 1, 0.3, 1] },
    },
  };

  const glowVariants: Variants = {
    hidden: { opacity: 0, scale: 0.8 },
    visible: {
      opacity: 1,
      scale: 1,
      transition: { duration: 0.3, ease: [0.16, 1, 0.3, 1], delay: 0 },
    },
  };

  return (
    <section className="relative flex min-h-screen w-full flex-col justify-center overflow-x-hidden pt-32 pb-24 font-mono">
      {/* Background Dot Grid */}
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_center,rgba(255,255,255,0.03)_1px,transparent_1px)] bg-size-[24px_24px]" />

      {/* Mosaic texture: the user's real mosaic image, fading out below.
          (The old code-drawn square grid is gone; it is what he rejected.) */}
      {mosaicUrl && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-[180px] opacity-30 [mask-image:linear-gradient(to_bottom,black,transparent)]"
          style={{
            backgroundImage: `url(${mosaicUrl})`,
            backgroundSize: "cover",
            backgroundPosition: "center",
          }}
        />
      )}

      {/* Ambient Glow behind heading */}
      <motion.div
        className="pointer-events-none absolute top-1/2 left-1/2 h-[400px] w-[600px] -translate-x-1/2 translate-y-[-60%] rounded-full"
        style={{
          background:
            "radial-gradient(ellipse at center, rgba(163,255,18,0.06) 0%, rgba(163,255,18,0.02) 40%, transparent 70%)",
        }}
        variants={glowVariants}
        initial="hidden"
        animate="visible"
      />

      {/* Decorative Technical Borders */}
      <div className="absolute top-24 right-0 left-0 hidden h-px bg-white/5 lg:block" />
      <div className="absolute right-0 bottom-24 left-0 hidden h-px bg-white/5 lg:block" />
      <div className="absolute top-0 bottom-0 left-8 hidden w-px bg-white/5 md:left-16 lg:block" />
      <div className="absolute top-0 right-8 bottom-0 hidden w-px bg-white/5 md:right-16 lg:block" />

      {/* Crosshairs at intersections */}
      <div className="absolute top-24 left-8 hidden h-4 w-4 -translate-x-1/2 -translate-y-1/2 md:left-16 lg:block">
        <div className="bg-primary/50 absolute top-1/2 right-0 left-0 h-px" />
        <div className="bg-primary/50 absolute top-0 bottom-0 left-1/2 w-px" />
      </div>
      <div className="absolute top-24 right-8 hidden h-4 w-4 translate-x-1/2 -translate-y-1/2 md:right-16 lg:block">
        <div className="absolute top-1/2 right-0 left-0 h-px bg-white/20" />
        <div className="absolute top-0 bottom-0 left-1/2 w-px bg-white/20" />
      </div>
      <div className="absolute bottom-24 left-8 hidden h-4 w-4 -translate-x-1/2 translate-y-1/2 md:left-16 lg:block">
        <div className="absolute top-1/2 right-0 left-0 h-px bg-white/20" />
        <div className="absolute top-0 bottom-0 left-1/2 w-px bg-white/20" />
      </div>
      <div className="absolute right-8 bottom-24 hidden h-4 w-4 translate-x-1/2 translate-y-1/2 md:right-16 lg:block">
        <div className="absolute top-1/2 right-0 left-0 h-px bg-white/20" />
        <div className="absolute top-0 bottom-0 left-1/2 w-px bg-white/20" />
      </div>

      {/* Abstract Background Concentric Circles (Left Edge) */}
      <div className="pointer-events-none absolute top-1/2 left-0 flex h-[800px] w-[800px] -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border border-white/5 opacity-30">
        <div className="flex h-[600px] w-[600px] items-center justify-center rounded-full border border-dashed border-white/10">
          <div className="flex h-[400px] w-[400px] items-center justify-center rounded-full border border-white/5">
            <div className="h-[200px] w-[200px] rounded-full border border-dashed border-white/5" />
          </div>
        </div>
      </div>

      <Container className="relative z-10 flex flex-1 flex-col justify-center">
        {/* Center-aligned Hero Content */}
        <motion.div
          className="mx-auto flex max-w-4xl flex-col items-center text-center"
          variants={containerVariants}
          initial="hidden"
          animate="visible"
        >
          {/* Badge */}
          <motion.div
            variants={itemVariants}
            className="text-primary mb-10 inline-flex items-center gap-2 border border-white/10 bg-white/3 px-4 py-1.5 text-xs font-bold tracking-widest uppercase backdrop-blur-sm"
          >
            Free for 15 links. No card required
          </motion.div>

          {/* Main Heading — 2 lines */}
          <motion.div variants={itemVariants}>
            <Heading
              as="h1"
              variant="big"
              className="text-foreground mb-2 font-sans leading-[0.95]"
            >
              Which{" "}
              <span className="relative inline-block min-w-[3ch]">
                <AnimatePresence mode="wait">
                  <motion.span
                    key={ROTATING_WORDS[wordIndex]}
                    className="text-primary inline-block"
                    initial={{ y: 12, opacity: 0, filter: "blur(4px)" }}
                    animate={{ y: 0, opacity: 1, filter: "blur(0px)" }}
                    exit={{
                      y: -12,
                      opacity: 0,
                      filter: "blur(4px)",
                      transition: { duration: 0.15, ease: "easeIn" },
                    }}
                    transition={{ duration: 0.3, ease: "easeOut" }}
                  >
                    {ROTATING_WORDS[wordIndex]}
                  </motion.span>
                </AnimatePresence>
              </span>
            </Heading>
          </motion.div>

          <motion.div variants={itemVariants}>
            <Heading
              as="h1"
              variant="big"
              className="mb-8 font-sans leading-[0.95]"
            >
              <span className="text-foreground">brought this </span>
              <span className="text-primary">signup?</span>
            </Heading>
          </motion.div>

          {/* Subheading */}
          <motion.div variants={itemVariants}>
            <SubHeading variant="big" className="mb-12 max-w-2xl text-pretty">
              SignupSleuth gives every post its own link and shows you a plain
              list of which post brought each signup. No setup, no analytics
              suite, no guessing.
            </SubHeading>
          </motion.div>

          {/* CTAs */}
          <motion.div
            variants={itemVariants}
            className="flex flex-col gap-4 sm:flex-row"
          >
            <Link
              href="/signup"
              className="group text-background bg-primary hover:bg-primary/90 inline-flex items-center justify-center gap-2 px-8 py-3 text-sm font-bold transition-all active:scale-[0.97]"
            >
              Start free
              <ArrowUpRight01Icon className="h-4 w-4 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
            </Link>
            <a
              href="#how"
              className="text-foreground inline-flex items-center justify-center border border-white/10 px-8 py-3 text-sm font-bold transition-all hover:bg-white/5 active:scale-[0.97]"
            >
              See how it works
            </a>
          </motion.div>

          {/* Social proof strip */}
          <motion.div
            variants={itemVariants}
            className="mt-16 flex flex-col items-center gap-4"
          >
            <div className="flex items-center gap-3 font-mono text-xs tracking-widest text-white/40 uppercase">
              <span className="h-px w-8 bg-white/10" />
              Picked by people who post every day
              <span className="h-px w-8 bg-white/10" />
            </div>
            <motion.div
              className="flex flex-wrap justify-center items-center gap-4 sm:gap-6"
              variants={{
                hidden: {},
                visible: {
                  transition: {
                    staggerChildren: 0.05,
                    delayChildren: 0,
                  },
                },
              }}
            >
              {["50 picks on Indie Hackers", "1 link per post", "$9/mo flat"].map(
                (stat) => (
                  <motion.div
                    key={stat}
                    variants={{
                      hidden: { opacity: 0, y: 12, filter: "blur(4px)" },
                      visible: {
                        opacity: 1,
                        y: 0,
                        filter: "blur(0px)",
                        transition: { duration: 0.25, ease: [0.16, 1, 0.3, 1] },
                      },
                    }}
                    className="border border-white/5 bg-white/2 px-4 py-2 text-xs font-bold tracking-wider text-white/60 uppercase"
                  >
                    {stat}
                  </motion.div>
                )
              )}
            </motion.div>
          </motion.div>
        </motion.div>

        {/* Dashboard preview */}
        <motion.div
          className="relative mx-auto mt-24 w-full max-w-4xl"
          initial={{ opacity: 0, y: 32, filter: "blur(4px)" }}
          animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
          transition={{ duration: 0.3, delay: 0.1, ease: [0.16, 1, 0.3, 1] }}
        >
          <DashboardMockup />

          {/* Floating signup toast */}
          <motion.div
            className="absolute -right-4 -top-6 hidden items-center gap-3 border border-white/10 bg-black/80 px-4 py-3 backdrop-blur-md shadow-2xl md:flex"
            animate={{ y: [0, -8, 0] }}
            transition={{ duration: 4, repeat: Infinity, ease: "easeInOut" }}
          >
            <span className="h-2 w-2 rounded-full bg-primary shadow-[0_0_8px_rgba(163,255,18,0.8)]" />
            <span className="font-mono text-xs text-white/80">
              New signup from <span className="font-bold text-white">Reel 14</span>
            </span>
          </motion.div>
        </motion.div>
      </Container>
    </section>
  );
}
