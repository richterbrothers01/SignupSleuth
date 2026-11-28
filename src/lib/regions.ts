export type RegionId = "us" | "au" | "in";

export type Region = {
  id: RegionId;
  name: string;
  /** Price shown on the Pro plan card, e.g. "$9". */
  price: string;
  /** Price shown in the region row, e.g. "$9/mo". */
  priceLabel: string;
  /** Circle flag SVG (hatscripts circle-flags). */
  flag: string;
  /** Fallback flag image (flagcdn) if the SVG fails to load. */
  flagFallback: string;
};

export const REGIONS: Region[] = [
  {
    id: "us",
    name: "United States",
    price: "$9",
    priceLabel: "$9/mo",
    flag: "https://hatscripts.github.io/circle-flags/flags/us.svg",
    flagFallback: "https://flagcdn.com/w80/us.png",
  },
  {
    id: "au",
    name: "Australia",
    price: "A$14",
    priceLabel: "A$14/mo",
    flag: "https://hatscripts.github.io/circle-flags/flags/au.svg",
    flagFallback: "https://flagcdn.com/w80/au.png",
  },
  {
    id: "in",
    name: "India",
    price: "₹99",
    priceLabel: "₹99/mo",
    flag: "https://hatscripts.github.io/circle-flags/flags/in.svg",
    flagFallback: "https://flagcdn.com/w80/in.png",
  },
];

export const REGION_STORAGE_KEY = "signupsleuth-region";

export const DEFAULT_REGION_ID: RegionId = "us";

export function isRegionId(value: unknown): value is RegionId {
  return value === "us" || value === "au" || value === "in";
}

export function getRegion(id: RegionId): Region {
  return REGIONS.find((region) => region.id === id) ?? REGIONS[0];
}
