import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { auth } from "@clerk/nextjs/server";
import DashboardLegalPage from "@/components/dashboard/DashboardLegalPage";

export const metadata: Metadata = {
  title: "Terms and Conditions | SignupSleuth",
  description:
    "The terms that cover using SignupSleuth: the service, the free plan, the $9 a month Pro plan, acceptable use, and liability.",
};

const SECTIONS: { heading: string; body: string[] }[] = [
  {
    heading: "1. The service",
    body: [
      "SignupSleuth gives every post its own short link and shows you a plain list of which post brought each signup. You create a link, share it, and when someone clicks it and later signs up, the signup is traced back to that post.",
      "The service is provided as it is, and we keep improving it. We may change or remove features, but we will not remove your data without telling you first.",
    ],
  },
  {
    heading: "2. Free plan",
    body: [
      "The free plan includes 15 links, with no card required. Links on the free plan keep working unless you delete them or close your account.",
      "If you need more than 15 links, you can move to Pro at any time.",
    ],
  },
  {
    heading: "3. Pro plan: $9 a month",
    body: [
      "Pro costs $9 a month and includes unlimited links, unlimited signups, and a custom subdomain for your short links.",
      "Pro is billed monthly. You can cancel at any time, and Pro stays active until the end of the month you already paid for. After that, your account moves back to the free plan, and your first 15 links keep working.",
      "Prices may change. If the price changes, we will tell you before the new price applies, and you can cancel before it does.",
    ],
  },
  {
    heading: "4. Acceptable use",
    body: [
      "Use SignupSleuth for honest attribution: tracing signups to your own posts and content. Do not use it to mislead people, to spam, to phish, or to link to content that breaks the law.",
      "Do not use short links to hide a destination that people would not expect. The redirect always goes to the destination you set, and that destination is your responsibility.",
      "We may suspend or close accounts that abuse the service, send spam, or link to harmful content.",
    ],
  },
  {
    heading: "5. Links and content responsibility",
    body: [
      "You are responsible for the destinations you link to and for the content of your posts. SignupSleuth only redirects a click to the destination you chose and records that a click happened.",
      "If a destination breaks, changes, or is taken down, the link will still redirect to it, and we cannot fix content we do not control.",
    ],
  },
  {
    heading: "6. Availability",
    body: [
      "We aim to keep the service running, but we do not promise uninterrupted availability. Redirects, the dashboard, and signup recording may be briefly unavailable during maintenance or outages.",
      "We keep backups, but you should keep your own copy of anything important, such as the list of your links and where they point.",
    ],
  },
  {
    heading: "7. Liability",
    body: [
      "To the extent the law allows, our liability for any claim related to the service is limited to the amount you paid us in the 12 months before the claim. We are not liable for lost profits, lost signups, or indirect losses.",
      "Nothing in these terms limits liability that cannot be limited by law.",
    ],
  },
  {
    heading: "8. Changes to these terms",
    body: [
      "We may update these terms when the service changes. If a change matters to you, we will tell you before it takes effect, and continuing to use the service after that means you accept the new terms.",
      "If you do not agree with a change, you can cancel and stop using the service.",
    ],
  },
];

// The auth check reads runtime data (Clerk auth()), so it lives in this
// async component inside a Suspense boundary: with Cache Components on,
// dynamic data access outside Suspense fails the build at prerender time.
// Signed-in visitors see the app shell (sidebar stays, content animates
// in); signed-out visitors keep the public minimal layout. auth() is
// wrapped so a missing Clerk setup never breaks the public page.
async function TermsContent() {
  let userId: string | null = null;
  try {
    userId = (await auth()).userId;
  } catch {
    userId = null;
  }
  const content = (
      <div className="mx-auto w-full max-w-2xl px-4 py-10 sm:px-6 sm:py-14">
        <Link
          href="/"
          className="font-mono text-xs font-bold tracking-widest text-primary uppercase hover:underline"
        >
          Back to home
        </Link>
        <h1 className="mt-6 text-3xl font-bold tracking-tight sm:text-4xl">
          Terms and Conditions
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-white/50">
          Last updated: 27 November 2026. These terms are written in plain
          language. If anything is unclear, ask us before you agree.
        </p>
        <div className="mt-8 space-y-8">
          {SECTIONS.map((section) => (
            <section key={section.heading}>
              <h2 className="text-lg font-bold tracking-tight text-primary">
                {section.heading}
              </h2>
              {section.body.map((paragraph) => (
                <p
                  key={paragraph.slice(0, 24)}
                  className="mt-2 text-sm leading-relaxed text-white/70"
                >
                  {paragraph}
                </p>
              ))}
            </section>
          ))}
        </div>
        <p className="mt-10 border-t border-white/10 pt-5 text-xs text-white/40">
          Questions about these terms? Email us and we will answer in plain
          language.
        </p>
      </div>
  );
  if (userId) {
    return <DashboardLegalPage active="terms">{content}</DashboardLegalPage>;
  }
  return (
    <main className="dark min-h-screen bg-[#101010] text-white">
      {content}
    </main>
  );
}

export default function TermsPage() {
  return (
    <Suspense
      fallback={<main className="dark min-h-screen bg-[#101010] text-white" />}
    >
      <TermsContent />
    </Suspense>
  );
}
