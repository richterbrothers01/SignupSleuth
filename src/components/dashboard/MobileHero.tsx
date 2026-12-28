"use client";

/**
 * Mobile hero (29 Dec 2026, user refs): dark, green gradient, big
 * number, rounded card, text rolling up out of clipped divs, lower
 * portion sunk/clipped at the card's bottom edge with a fade mask.
 * Transform/opacity only, springs — no layout animation, no jank.
 */
import { motion } from "framer-motion";

const EASE = [0.22, 1, 0.36, 1] as const;

export function RevealLine({
  children,
  delay = 0,
  className = "",
}: {
  children: React.ReactNode;
  delay?: number;
  className?: string;
}) {
  return (
    <span className={`block overflow-hidden ${className}`}>
      <motion.span
        initial={{ y: "112%" }}
        animate={{ y: 0 }}
        transition={{ duration: 0.65, delay, ease: EASE }}
        className="block will-change-transform"
      >
        {children}
      </motion.span>
    </span>
  );
}

function RollingDigit({ digit, delay }: { digit: number; delay: number }) {
  return (
    <span className="relative inline-block h-[1em] w-[0.62em] overflow-hidden align-baseline">
      <motion.span
        initial={{ y: 0 }}
        animate={{ y: `-${digit}em` }}
        transition={{ type: "spring", stiffness: 90, damping: 20, delay }}
        className="absolute left-0 top-0 flex flex-col will-change-transform"
      >
        {Array.from({ length: 10 }, (_, i) => (
          <span key={i} className="flex h-[1em] items-center justify-center leading-none">
            {i}
          </span>
        ))}
      </motion.span>
    </span>
  );
}

export function RollingNumber({ value }: { value: number }) {
  const text = String(Math.max(0, Math.floor(value)));
  return (
    <span aria-label={text} className="inline-flex leading-none tabular-nums">
      {text.split("").map((ch, i) => (
        <RollingDigit key={`${text.length}-${i}`} digit={Number(ch)} delay={0.15 + i * 0.07} />
      ))}
    </span>
  );
}

export default function MobileHero({
  label,
  value,
  caption,
  stats,
}: {
  label: string;
  value: number;
  caption: string;
  stats: { label: string; value: string }[];
}) {
  return (
    <motion.section
      initial={{ opacity: 0, y: 18, scale: 0.985 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ duration: 0.45, ease: EASE }}
      className="relative mb-4 overflow-hidden rounded-[28px] border border-primary/25 md:hidden"
      style={{
        background:
          "linear-gradient(155deg, rgba(163,255,18,0.30) 0%, rgba(74,160,20,0.18) 42%, rgba(12,18,10,0.72) 100%)",
        backdropFilter: "blur(12px)",
      }}
      aria-label={label}
    >
      {/* soft rings, sunk into the gradient */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-16 -top-20 h-56 w-56 rounded-full border border-primary/25"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-8 -top-12 h-40 w-40 rounded-full border border-primary/20"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-black/55 to-transparent"
      />

      <div className="relative px-5 pt-5">
        <RevealLine className="font-mono text-[10px] font-bold tracking-[0.22em] text-primary/90 uppercase">
          {label}
        </RevealLine>

        {/* Big number rolls up; its lower edge stays sunk/clipped
            behind the card's bottom fade — the ref look. */}
        <div
          className="mt-1 overflow-hidden"
          style={{
            maskImage:
              "linear-gradient(to bottom, black 72%, transparent 104%)",
            WebkitMaskImage:
              "linear-gradient(to bottom, black 72%, transparent 104%)",
          }}
        >
          <motion.div
            initial={{ y: "38%" }}
            animate={{ y: "7%" }}
            transition={{ duration: 0.8, delay: 0.1, ease: EASE }}
            className="font-mono text-[92px] font-bold tracking-tighter text-white will-change-transform"
          >
            <RollingNumber value={value} />
          </motion.div>
        </div>

        <RevealLine delay={0.35} className="-mt-3 text-sm font-semibold text-white/85">
          {caption}
        </RevealLine>

        <div className="mt-4 grid grid-cols-3 gap-2 pb-5">
          {stats.slice(0, 3).map((stat, i) => (
            <motion.div
              key={stat.label}
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.45, delay: 0.4 + i * 0.08, ease: EASE }}
              className="rounded-2xl border border-white/12 bg-black/35 px-3 py-2.5 backdrop-blur-md"
            >
              <p className="truncate font-mono text-[9px] font-bold tracking-widest text-white/45 uppercase">
                {stat.label}
              </p>
              <p className="mt-0.5 truncate font-mono text-base font-bold text-white">
                {stat.value}
              </p>
            </motion.div>
          ))}
        </div>
      </div>
    </motion.section>
  );
}
