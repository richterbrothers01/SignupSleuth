import type { NextConfig } from "next";

// Content-Security-Policy strategy:
// - Enforcing header carries ONLY `frame-ancestors 'self'`: nothing in
//   this app needs to be iframed by another origin (no <iframe> embeds
//   of our pages anywhere), so clickjacking protection is safe to
//   enforce today. X-Frame-Options below says the same for old browsers.
// - The full policy ships as Report-Only. Clerk (script/style/connect
//   from *.clerk.accounts.dev / *.clerk.com, avatars from img.clerk.com)
//   and Cloudflare Turnstile (challenges.cloudflare.com script + iframe)
//   load cross-origin, and Next.js + Clerk inject inline scripts/styles,
//   so an enforcing policy without nonces would break sign-in. Report-
//   Only lets violations surface in the console first; promote it to
//   enforcing once it runs clean (and inline script/style can move to
//   nonces, dropping 'unsafe-inline'/'unsafe-eval').
const contentSecurityPolicyReportOnly = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline' 'unsafe-eval' https://*.clerk.accounts.dev https://*.clerk.com https://challenges.cloudflare.com https://us.i.posthog.com https://us-assets.i.posthog.com",
  "style-src 'self' 'unsafe-inline' https://*.clerk.accounts.dev https://*.clerk.com",
  // blob: is the decoded auth-mosaic image; the rest are avatar/flag CDNs
  // already used by the UI.
  "img-src 'self' data: blob: https://img.clerk.com https://flagcdn.com https://ui-avatars.com https://hatscripts.github.io https://us.i.posthog.com https://us-assets.i.posthog.com",
  // next/font/google self-hosts Inter + JetBrains Mono at build time.
  "font-src 'self' data:",
  "connect-src 'self' https://*.clerk.accounts.dev https://*.clerk.com https://*.clerk-telemetry.com https://challenges.cloudflare.com https://api.github.com https://us.i.posthog.com https://us-assets.i.posthog.com",
  "frame-src https://challenges.cloudflare.com https://*.clerk.accounts.dev https://*.clerk.com",
  "worker-src 'self' blob:",
  "manifest-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self' https://*.clerk.accounts.dev https://*.clerk.com",
  "frame-ancestors 'self'",
].join("; ");

const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  {
    key: "Referrer-Policy",
    value: "strict-origin-when-cross-origin",
  },
  {
    key: "Permissions-Policy",
    value: "camera=(), microphone=(), geolocation=(), browsing-topics=()",
  },
  { key: "X-Frame-Options", value: "SAMEORIGIN" },
  {
    // No `preload`: the app also serves from a workers.dev subdomain,
    // which cannot be preload-listed, and preload is hard to undo.
    // Browsers ignore this header over plain HTTP (e.g. localhost dev).
    key: "Strict-Transport-Security",
    value: "max-age=31536000; includeSubDomains",
  },
  {
    key: "Content-Security-Policy",
    value: "frame-ancestors 'self'",
  },
  {
    key: "Content-Security-Policy-Report-Only",
    value: contentSecurityPolicyReportOnly,
  },
];

const nextConfig: NextConfig = {
  /* config options here */
  // cacheComponents/partialPrefetching removed: OpenNext on Cloudflare
  // does not fully support them and requests hung in production.
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: securityHeaders,
      },
    ];
  },
};

export default nextConfig;

// Lets `next dev` see Cloudflare bindings locally. No effect on Vercel.
import { initOpenNextCloudflareForDev } from "@opennextjs/cloudflare";
initOpenNextCloudflareForDev();
