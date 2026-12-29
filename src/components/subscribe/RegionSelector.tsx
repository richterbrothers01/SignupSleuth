"use client";

import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion, MotionConfig } from "motion/react";
import { Check, ChevronDown, X } from "lucide-react";
import useMeasure from "react-use-measure";
import { REGIONS, type Region, type RegionId } from "@/lib/regions";
import { cn } from "@/lib/utils";

const MORE_COUNTRIES_NOTE =
  "More countries coming soon — only the United States, Australia and India are available for now.";

function FlagImg({ region }: { region: Region }) {
  const [src, setSrc] = useState(region.flag);
  // Region can change while this component stays mounted (trigger
  // reuses the same FlagImg) — without syncing, picking India kept
  // showing the previous US flag next to the India label.
  useEffect(() => {
    setSrc(region.flag);
  }, [region.flag]);
  return (
    <img
      src={src}
      onError={() => {
        if (src !== region.flagFallback) setSrc(region.flagFallback);
      }}
      alt={`${region.name} flag`}
      loading="lazy"
      className="h-8 w-8 shrink-0 rounded-full object-cover ring-1 ring-white/10"
    />
  );
}

/**
 * Region picker for the subscribe page, modelled exactly on the portfolio
 * LinkSelector (useMeasure + outer motion.div width/height spring,
 * AnimatePresence popLayout, trigger ↔ expanded swap, whileTap 0.97,
 * outside-close on mousedown AND touchstart).
 *
 * HARD RULE (portfolio lesson): no layoutId and no layout="position"
 * anywhere in this file. Those shared-layout props caused the blank-pill
 * bug on the portfolio — the trigger could render invisible after a pick.
 * The spring animation does not need them.
 *
 * WIDTH IS NOT ANIMATED — deliberately. Animating width to the measured
 * inner width (bounds.width) is a feedback loop: the inner width depends
 * on this div's width, so every size change during the spring re-measures
 * slightly smaller and the bar ratchets down to a sliver on its own
 * (seen live 29 Nov 2026: 442px at load, 157px after 3s, ~10px after 8s,
 * untouched). Width stays fixed at 100%; only height is animated, and
 * height is safe because the inner height is set by its content, not by
 * this div.
 */
export default function RegionSelector({
  selectedId,
  onSelect,
}: {
  selectedId: RegionId;
  onSelect: (id: RegionId) => void;
}) {
  const [isOpen, setIsOpen] = useState(false);
  const [ref, bounds] = useMeasure();
  const containerRef = useRef<HTMLDivElement>(null);

  const selected = REGIONS.find((r) => r.id === selectedId) ?? REGIONS[0];

  useEffect(() => {
    function handleClickOutside(e: MouseEvent | TouchEvent) {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setIsOpen(false);
      }
    }
    if (!isOpen) return undefined;
    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("touchstart", handleClickOutside);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("touchstart", handleClickOutside);
    };
  }, [isOpen]);

  return (
    <MotionConfig
      transition={{ type: "spring", stiffness: 200, damping: 25, mass: 1 }}
    >
      <motion.div
        ref={containerRef}
        animate={{
          height: bounds.height > 0 ? bounds.height : "auto",
        }}
        className="w-full rounded-xl border border-white/10 bg-[#171717]"
      >
        <div ref={ref}>
          <AnimatePresence mode="popLayout" initial={false}>
            {!isOpen ? (
              <motion.button
                key="trigger"
                type="button"
                onClick={() => setIsOpen(true)}
                exit={{ opacity: 0, transition: { duration: 0 } }}
                className="flex w-full items-center gap-3 px-3 py-2.5 text-left"
              >
                <FlagImg region={selected} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-semibold text-white">
                    {selected.name}
                  </span>
                  <span className="block font-mono text-xs text-white/50">
                    {selected.priceLabel}
                  </span>
                </span>
                <ChevronDown className="h-5 w-5 shrink-0 text-white/50" />
              </motion.button>
            ) : (
              <motion.div
                key="expanded"
                exit={{ opacity: 0, transition: { duration: 0.2 } }}
                className="p-2"
              >
                <div className="flex items-center justify-between px-2 pt-1 pb-2">
                  <span className="font-mono text-[10px] font-bold tracking-widest text-white/40 uppercase">
                    Choose your region
                  </span>
                  <button
                    type="button"
                    onClick={() => setIsOpen(false)}
                    aria-label="Close menu"
                    title="Close menu"
                    className="rounded-md p-1 text-white/50 transition-colors hover:bg-white/5 hover:text-white"
                  >
                    <X className="h-5 w-5" />
                  </button>
                </div>

                <div className="space-y-1">
                  {REGIONS.map((region) => {
                    const active = region.id === selected.id;
                    return (
                      <motion.button
                        key={region.id}
                        type="button"
                        onClick={() => {
                          onSelect(region.id);
                          setIsOpen(false);
                        }}
                        whileTap={{ scale: 0.97 }}
                        aria-pressed={active}
                        className={cn(
                          "flex w-full items-center gap-3 rounded-lg border px-2 py-1.5 text-left transition-colors duration-200",
                          active
                            ? "border-primary/50 bg-primary/10"
                            : "border-transparent hover:bg-white/5"
                        )}
                      >
                        <FlagImg region={region} />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-semibold text-white">
                            {region.name}
                          </span>
                          <span className="block font-mono text-xs text-white/50">
                            {region.priceLabel}
                          </span>
                        </span>
                        <span className="flex h-5 w-5 shrink-0 items-center justify-center">
                          {active && (
                            <Check
                              className="h-4 w-4 text-primary"
                              strokeWidth={3.5}
                            />
                          )}
                        </span>
                      </motion.button>
                    );
                  })}
                </div>

                <p className="px-2 pt-2 pb-1 text-xs leading-relaxed text-white/40">
                  {MORE_COUNTRIES_NOTE}
                </p>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </motion.div>
    </MotionConfig>
  );
}
