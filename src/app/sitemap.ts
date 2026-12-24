import type { MetadataRoute } from "next";

const BASE = "https://signupsleuth.vercel.app";

// Only public, indexable pages. App/auth/redirect routes are excluded
// (and disallowed in robots.ts).
const PUBLIC_PATHS = [
  "/",
  "/privacy",
  "/terms",
  "/refund",
  "/payment-terms",
  "/subscription-policy",
  "/taxes",
  "/chargebacks",
];

export default function sitemap(): MetadataRoute.Sitemap {
  return PUBLIC_PATHS.map((path) => ({
    url: `${BASE}${path === "/" ? "" : path}`,
    changeFrequency: path === "/" ? "weekly" : "monthly",
    priority: path === "/" ? 1 : 0.4,
  }));
}
