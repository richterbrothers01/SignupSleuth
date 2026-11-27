"use client";

import { motion, type Variants } from "motion/react";
import Heading from "./heading";
import Container from "./container";

function TemplateCard({
  variants,
  children,
}: {
  variants: Variants;
  children: React.ReactNode;
}) {
  return (
    <motion.div
      variants={variants}
      className="w-full h-[700px] md:h-[1000px] border border-white/10 bg-black/40 backdrop-blur-md relative group cursor-crosshair hover:bg-white/2 transition-colors duration-300"
    >
      {/* Corner Accents */}
      <div className="absolute top-0 left-0 w-2 h-2 border-t border-l border-white/40"></div>
      <div className="absolute top-0 right-0 w-2 h-2 border-t border-r border-white/40"></div>
      <div className="absolute bottom-0 left-0 w-2 h-2 border-b border-l border-white/40"></div>
      <div className="absolute bottom-0 right-0 w-2 h-2 border-b border-r border-white/40"></div>

      {children}
    </motion.div>
  );
}

function BrowserMockup({
  children,
  url,
}: {
  children: React.ReactNode;
  url: string;
}) {
  return (
    <div className="w-full h-full flex flex-col">
      {/* Tech Header */}
      <div className="h-12 border-b border-white/10 bg-white/5 flex items-center px-4 md:px-6 gap-2 md:gap-4 w-full">
        {/* Techy "traffic lights" */}
        <div className="flex gap-2">
          <div className="w-2 h-2 bg-white/20 group-hover:bg-destructive/80 transition-colors" />
          <div className="w-2 h-2 bg-white/20 group-hover:bg-yellow-500/80 transition-colors" />
          <div className="w-2 h-2 bg-white/20 group-hover:bg-primary/80 transition-colors" />
        </div>
        <div className="ml-2 md:ml-4 flex-1 flex justify-center min-w-0">
          <div className="px-2 md:px-4 py-1 text-[10px] md:text-xs border border-white/10 text-white/50 font-mono w-full max-w-[280px] md:w-76 text-center tracking-widest uppercase truncate">
            {url}
          </div>
        </div>
        {/* Right side spacer to keep center aligned */}
        <div className="w-6 md:w-10"></div>
      </div>

      <div className="flex-1 w-full flex flex-col items-center justify-center p-2 md:p-4 relative overflow-hidden">
        {/* Technical background grid */}
        <div className="absolute inset-0 bg-[linear-gradient(to_right,rgba(255,255,255,0.03)_1px,transparent_1px),linear-gradient(to_bottom,rgba(255,255,255,0.03)_1px,transparent_1px)] bg-size-[24px_24px]"></div>
        {children}
      </div>
    </div>
  );
}

const SIGNUP_ROWS = [
  { post: "Reel 14", channel: "Instagram", signups: 6, clicks: 84, source: "link" },
  { post: "Post 22", channel: "X", signups: 4, clicks: 61, source: "link" },
  { post: "Reddit thread", channel: "Reddit", signups: 3, clicks: 47, source: "field" },
  { post: "Short 7", channel: "YouTube", signups: 2, clicks: 39, source: "link" },
  { post: "Unknown", channel: "Google search", signups: 3, clicks: 0, source: "field" },
];

function DashboardMockup() {
  return (
    <div className="flex-1 w-full border border-white/20 flex flex-col bg-black relative z-10 overflow-hidden group-hover:border-primary/50 transition-colors duration-500">
      {/* Top stats */}
      <div className="grid grid-cols-3 gap-px border-b border-white/10 bg-white/5">
        {[
          { label: "Signups", value: "18" },
          { label: "Clicks", value: "231" },
          { label: "Top post", value: "Reel 14" },
        ].map((stat) => (
          <div key={stat.label} className="bg-black px-4 py-4 md:px-6">
            <div className="font-mono text-[10px] tracking-widest text-white/40 uppercase">
              {stat.label}
            </div>
            <div className="mt-1 font-mono text-xl font-bold tabular-nums md:text-2xl">
              {stat.value}
            </div>
          </div>
        ))}
      </div>

      {/* Signup rows */}
      <div className="flex-1 w-full overflow-hidden">
        {SIGNUP_ROWS.map((row, i) => (
          <motion.div
            key={row.post}
            initial={{ opacity: 0, x: -12 }}
            whileInView={{ opacity: 1, x: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.5, delay: 0.3 + i * 0.1 }}
            className="flex items-center gap-3 border-b border-white/5 px-4 py-3.5 md:px-6"
          >
            <span className="w-28 shrink-0 truncate font-mono text-xs font-bold text-white/90 md:w-40">
              {row.post}
            </span>
            <span className="hidden w-24 shrink-0 font-mono text-[10px] tracking-widest text-white/40 uppercase sm:block">
              {row.channel}
            </span>
            <div className="h-5 flex-1 bg-white/5">
              <motion.div
                className="h-full bg-primary/80"
                initial={{ width: 0 }}
                whileInView={{ width: `${(row.signups / 6) * 100}%` }}
                viewport={{ once: true }}
                transition={{ duration: 0.8, delay: 0.4 + i * 0.1, ease: "easeOut" }}
              />
            </div>
            <span className="w-20 shrink-0 text-right font-mono text-xs font-bold tabular-nums">
              {row.signups} <span className="text-white/40">signups</span>
            </span>
            <span
              className={
                row.source === "field"
                  ? "hidden w-14 shrink-0 text-right font-mono text-[10px] tracking-widest text-primary uppercase md:block"
                  : "hidden w-14 shrink-0 text-right font-mono text-[10px] tracking-widest text-white/40 uppercase md:block"
              }
            >
              {row.source === "field" ? "via field" : "via link"}
            </span>
          </motion.div>
        ))}
      </div>

      {/* Footnote */}
      <div className="border-t border-white/10 px-4 py-3 md:px-6">
        <p className="font-mono text-[10px] leading-relaxed tracking-widest text-white/40 uppercase">
          3 signups said “Instagram” in the field. The links never saw them.
          Unknown stays visible, never hidden.
        </p>
      </div>
    </div>
  );
}

export default function TemplateBento() {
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
    <section
      id="dashboard"
      className="py-24 md:py-32 relative overflow-hidden bg-[#101010] font-mono"
    >
      {/* Decorative Technical Borders */}
      <div className="hidden lg:block absolute top-0 left-0 w-full border-t border-white/5" />

      <Container className="relative z-10 mx-auto">
        <motion.div
          className="mb-16 flex flex-col items-start md:items-center text-left md:text-center"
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
            YOUR DASHBOARD
          </motion.div>
          <motion.div variants={itemVariants}>
            <Heading as="h2" variant="big" className="text-balance text-foreground font-sans">
              The whole product, <span className="text-primary">on one page</span>
            </Heading>
          </motion.div>
          <motion.p
            variants={itemVariants}
            className="mt-6 text-sm text-white/50 text-pretty max-w-2xl font-mono uppercase tracking-widest leading-relaxed"
          >
            No tabs, no funnels, no charts you will never read. One list.
          </motion.p>
        </motion.div>

        <motion.div
          variants={containerVariants}
          initial="hidden"
          whileInView="visible"
          viewport={{ once: true, margin: "-50px" }}
        >
          <TemplateCard variants={itemVariants}>
            <BrowserMockup url="[ APP.SIGNUPSLEUTH.COM ]">
              <DashboardMockup />

              <div className="mt-2 md:mt-4 relative z-10 w-full overflow-hidden">
                <p className="text-xs md:text-sm font-bold text-white/40 tracking-[0.2em] uppercase flex flex-wrap justify-center gap-x-3 md:gap-x-6 gap-y-2">
                  <span className="hover:text-primary transition-colors cursor-pointer">LINKS</span>
                  <span className="text-white/20">{"//"}</span>
                  <span className="hover:text-primary transition-colors cursor-pointer">SIGNUPS</span>
                  <span className="text-white/20">{"//"}</span>
                  <span className="hover:text-primary transition-colors cursor-pointer">SOURCES</span>
                  <span className="text-white/20">{"//"}</span>
                  <span className="hover:text-primary transition-colors cursor-pointer">TOP POSTS</span>
                </p>
              </div>
            </BrowserMockup>
          </TemplateCard>
        </motion.div>
      </Container>
    </section>
  );
}
