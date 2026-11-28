"use client";

import { useState } from "react";
import { CheckmarkCircle01Icon } from "hugeicons-react";
import { ScrollFadeList } from "@/components/ui/scroll-fade-list";
import { REGIONS, type Region, type RegionId } from "@/lib/regions";
import { cn } from "@/lib/utils";

type SelectorItem =
  | { key: string; kind: "region"; region: Region }
  | { key: string; kind: "note" };

const ITEMS: SelectorItem[] = [
  ...REGIONS.map((region) => ({
    key: region.id,
    kind: "region" as const,
    region,
  })),
  { key: "note", kind: "note" as const },
];

const MORE_COUNTRIES_NOTE =
  "More countries coming soon — only the United States, Australia and India are available for now.";

function FlagImg({ region }: { region: Region }) {
  const [src, setSrc] = useState(region.flag);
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
 * Region picker for the subscribe page, built on the user's ScrollFadeList
 * scroller: circle flag + country name + price per row, the selected row
 * highlighted with the lime accent. The last scroller item is a note, not
 * a region. Dark surface to match the dashboard (the shell is always dark).
 */
export default function RegionSelector({
  selectedId,
  onSelect,
}: {
  selectedId: RegionId;
  onSelect: (id: RegionId) => void;
}) {
  return (
    <ScrollFadeList
      getKey={(item) => item.key}
      items={ITEMS}
      maxFadeHeight={56}
      className="relative overflow-hidden rounded-xl border border-white/10 bg-[#171717] [--scroll-fade-list-bg:#171717] [--scrollbar-gutter-width:10px]"
      scrollClassName="h-56 overflow-y-auto overscroll-contain [scrollbar-gutter:stable]"
      renderItem={(item) => {
        if (item.kind === "note") {
          return (
            <p className="px-2 py-1.5 text-xs leading-relaxed text-white/40">
              {MORE_COUNTRIES_NOTE}
            </p>
          );
        }
        const { region } = item;
        const selected = region.id === selectedId;
        return (
          <button
            type="button"
            onClick={() => onSelect(region.id)}
            aria-pressed={selected}
            className={cn(
              "flex w-full items-center gap-3 rounded-lg border px-2 py-1.5 text-left transition-all duration-200 active:scale-[0.98]",
              selected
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
            {selected ? (
              <CheckmarkCircle01Icon className="h-5 w-5 shrink-0 text-primary" />
            ) : (
              <span className="h-2 w-2 shrink-0 rounded-full bg-white/20" />
            )}
          </button>
        );
      }}
    />
  );
}
