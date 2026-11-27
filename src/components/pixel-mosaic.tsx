import { cn } from "@/lib/utils";

/**
 * Pixel-mosaic texture: lime, teal and cream squares on near-black, drawn
 * with plain CSS. Deterministic (seeded), so server and client render the
 * same grid and there is no hydration mismatch. No external images.
 */
function mulberry32(seed: number) {
  let a = seed;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const TEAL = "45, 212, 191";
const CREAM = "245, 240, 220";

export default function PixelMosaic({
  className,
  cols = 28,
  rows = 10,
  seed = 7,
}: {
  className?: string;
  cols?: number;
  rows?: number;
  seed?: number;
}) {
  const rand = mulberry32(seed);
  const cells = Array.from({ length: cols * rows }, (_, i) => {
    const col = i % cols;
    const row = Math.floor(i / cols);
    const t = (col / Math.max(cols - 1, 1) + row / Math.max(rows - 1, 1)) / 2;
    const roll = rand();
    if (roll < 0.16) {
      return `rgba(${Math.round(163 - 118 * t)}, ${Math.round(255 - 43 * t)}, ${Math.round(18 + 173 * t)}, ${0.5 + rand() * 0.5})`;
    }
    if (roll < 0.24) {
      return `rgba(${TEAL}, ${0.35 + rand() * 0.45})`;
    }
    if (roll < 0.28) {
      return `rgba(${CREAM}, ${0.4 + rand() * 0.4})`;
    }
    if (roll < 0.36) {
      return `rgba(255, 255, 255, ${0.03 + rand() * 0.05})`;
    }
    return "transparent";
  });

  return (
    <div
      aria-hidden="true"
      className={cn("grid", className)}
      style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}
    >
      {cells.map((background, i) => (
        <span
          key={i}
          className="aspect-square w-full"
          style={{ background }}
        />
      ))}
    </div>
  );
}
