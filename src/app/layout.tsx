import type { Metadata } from "next";
import Script from "next/script";
import { Inter, JetBrains_Mono } from "next/font/google";
import { ClerkProvider } from "@clerk/nextjs";
import "./globals.css";
import CookieBanner from "@/components/cookie-banner";
import MobileGate from "@/components/MobileGate";
import LogoutWarning from "@/components/LogoutWarning";

const inter = Inter({
  variable: "--font-sans",
  subsets: ["latin"],
});

const jetbrainsMono = JetBrains_Mono({
  variable: "--font-mono",
  subsets: ["latin"],
});

const SITE_URL = "https://signupsleuth.vercel.app";
const SITE_TITLE = "SignupSleuth | Know which post brought each signup";
const SITE_DESCRIPTION =
  "SignupSleuth gives every post its own link and shows you a plain list of which post brought each signup. No dashboard, no setup, no guessing.";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  // No title template: legal pages already carry "| SignupSleuth" in
  // their own titles, and a template would duplicate the brand.
  title: SITE_TITLE,
  description: SITE_DESCRIPTION,
  applicationName: "SignupSleuth",
  verification: {
    google: "Kw43-R9e4rya-X1SGDGAohGql1ooMnrjq6y9lLMUN6o",
  },
  alternates: {
    canonical: "/",
  },
  robots: {
    index: true,
    follow: true,
  },
  openGraph: {
    type: "website",
    siteName: "SignupSleuth",
    title: SITE_TITLE,
    description: SITE_DESCRIPTION,
    url: SITE_URL,
    images: [{ url: "/logo-s-trail.svg", alt: "SignupSleuth logo" }],
  },
  twitter: {
    card: "summary",
    title: SITE_TITLE,
    description: SITE_DESCRIPTION,
    images: ["/logo-s-trail.svg"],
  },
  icons: {
    icon: "/logo-s-trail.svg",
  },
};

// Truthful structured data only: mirrors visible site copy (free plan
// with 15 tracked links, Pro $9/mo — see landing pricing). No ratings,
// reviews or claims the site does not make.
const jsonLd = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "Organization",
      "@id": `${SITE_URL}/#organization`,
      name: "SignupSleuth",
      url: SITE_URL,
      logo: `${SITE_URL}/logo-s-trail.svg`,
      sameAs: ["https://github.com/richterbrothers01"],
    },
    {
      "@type": "WebSite",
      "@id": `${SITE_URL}/#website`,
      name: "SignupSleuth",
      url: SITE_URL,
      publisher: { "@id": `${SITE_URL}/#organization` },
    },
    {
      "@type": "SoftwareApplication",
      "@id": `${SITE_URL}/#app`,
      name: "SignupSleuth",
      url: SITE_URL,
      applicationCategory: "BusinessApplication",
      operatingSystem: "Web",
      description: SITE_DESCRIPTION,
      publisher: { "@id": `${SITE_URL}/#organization` },
      offers: [
        {
          "@type": "Offer",
          name: "Free",
          price: "0",
          priceCurrency: "USD",
          description: "15 tracked links, 1 link per post.",
        },
        {
          "@type": "Offer",
          name: "Pro",
          price: "9",
          priceCurrency: "USD",
          description:
            "Unlimited tracked links and unlimited signups.",
        },
      ],
    },
  ],
};

// Runs before first paint: reads the saved theme so the page never flashes
// the wrong theme. Dark is the default when nothing is saved. "system"
// follows the device's prefers-color-scheme.
// Dogfood capture, before first paint: a short link can land on ANY
// page (the homepage included), not just /signup. Store ss_ref from
// the URL immediately, before any auth handshake redirect can strip
// the query string. Reporting happens only on signup success (the
// full snippet on /signup + finalizeAndGo), never here.
const ssRefCaptureScript = `(function(){try{var c=new URLSearchParams(window.location.search).get('ss_ref');if(c)localStorage.setItem('ss_ref',c);}catch(e){}})();`;

const themeScript = `(function(){try{var t=localStorage.getItem('signupsleuth-theme');if(t!=='light'&&t!=='dark'&&t!=='system')t='dark';var e=t==='system'?(window.matchMedia('(prefers-color-scheme: light)').matches?'light':'dark'):t;document.documentElement.setAttribute('data-theme',e);}catch(e){document.documentElement.setAttribute('data-theme','dark');}})();`;

// PostHog analytics (official snippet). The project API key is a public
// client key, safe to ship in page HTML. Loads array.js from the US
// ingestion host; CSP report-only policy in next.config.ts allows
// us.i.posthog.com / us-assets.i.posthog.com for script + connect.
const posthogScript = `!function(t,e){var o,n,p,r;e.__SV||(window.posthog=e,e._i=[],e.init=function(i,s,a){function g(t,e){var o=e.split(".");2==o.length&&(t=t[o[0]],e=o[1]),t[e]=function(){t.push([e].concat(Array.prototype.slice.call(arguments,0)))}}(p=t.createElement("script")).type="text/javascript",p.crossOrigin="anonymous",p.async=!0,p.src=s.api_host.replace(".i.posthog.com","-assets.i.posthog.com")+"/static/array.js",(r=t.getElementsByTagName("script")[0]).parentNode.insertBefore(p,r);var u=e;for(void 0!==a?u=e[a]=[]:a="posthog",u.people=u.people||[],u.toString=function(t){var e="posthog";return"posthog"!==a&&(e+="."+a),t||(e+=" (stub)"),e},u.people.toString=function(){return u.toString(1)+".people (stub)"},o="capture identify alias people.set people.set_once set_config register register_once unregister opt_out_capturing has_opted_out_capturing opt_in_capturing reset isFeatureEnabled onFeatureFlags getFeatureFlag getFeatureFlagPayload reloadFeatureFlags group updateEarlyAccessFeatureEnrollment getEarlyAccessFeatures getActiveMatchingSurveys getSurveys getNextSurveyStep onSessionId setPersonProperties".split(" "),n=0;n<o.length;n++)g(u,o[n]);e._i.push([i,s,a])},e.__SV=1)}(document,window.posthog||[]);posthog.init('phc_qCMg4gkBAT4CQNBuPsM2SthGRw3HPMNTzG4gcWYihNRi',{api_host:'https://us.i.posthog.com',defaults:'2025-05-24'});`;

// Clerk is only mounted when the publishable key is set. Without it the
// site still renders, and the auth pages say so plainly instead of
// crashing or faking a sign-in.
const clerkConfigured = Boolean(
  process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY
);

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const body = (
    <>
      {/* Dogfood: own snippet site-wide in capture-only mode, so any
          landing page stores ss_ref. It never auto-reports here —
          reporting is signup-success only (full snippet on /signup). */}
      <Script
        src="https://sign.upsleuth.workers.dev/snippet.js?capture=1"
        strategy="afterInteractive"
      />
      {children}
      <CookieBanner />
      <MobileGate />
    </>
  );

  return (
    <html lang="en" data-theme="dark" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: ssRefCaptureScript }} />
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
        <script dangerouslySetInnerHTML={{ __html: posthogScript }} />
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
        />
      </head>
      <body
        className={`${inter.variable} ${jetbrainsMono.variable} bg-[#101010] font-sans text-white antialiased`}
      >
        {clerkConfigured ? (
          <ClerkProvider
            signInUrl="/login"
            signUpUrl="/signup"
            afterSignOutUrl="/"
          >
            {body}
            <LogoutWarning />
          </ClerkProvider>
        ) : (
          body
        )}
      </body>
    </html>
  );
}
