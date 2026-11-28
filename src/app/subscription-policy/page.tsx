import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { auth } from "@clerk/nextjs/server";
import DashboardLegalPage from "@/components/dashboard/DashboardLegalPage";

export const metadata: Metadata = {
  title: "Subscription & Auto-Renewal Policy | SignupSleuth",
  description:
    "How the Pro monthly subscription and auto-renewal work, how to cancel, and what happens after you cancel.",
};

const SECTIONS: { heading: string; body: string[] }[] = [
  {
    heading: "1. Monthly subscription",
    body: [
      "Pro is a monthly subscription. It renews on the same date each month until you cancel it.",
    ],
  },
  {
    heading: "2. Auto-renewal",
    body: [
      "Your subscription renews automatically. You will be charged the plan price for your region each month unless you cancel before the renewal date.",
    ],
  },
  {
    heading: "3. How to cancel",
    body: [
      "Cancel at any time from Settings in your dashboard. There is no fee for cancelling and no notice period.",
    ],
  },
  {
    heading: "4. After you cancel",
    body: [
      "Pro stays active until the end of the month you already paid for. After that your account moves back to the free plan, and your first 15 links keep working. Nothing is deleted when you cancel.",
    ],
  },
  {
    heading: "5. Changing region",
    body: [
      "Your region sets the currency you pay in. If you move country, contact us and we will change it from your next renewal.",
    ],
  },
];

// The auth check reads runtime data (Clerk auth()), so it lives in this
// async component inside a Suspense boundary: with Cache Components on,
// dynamic data access outside Suspense fails the build at prerender time.
// Signed-in visitors see the app shell (sidebar stays, content animates
// in); signed-out visitors keep the public minimal layout. auth() is
// wrapped so a missing Clerk setup never breaks the public page.
async function SubscriptionPolicyContent() {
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
          Subscription &amp; Auto-Renewal Policy
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-white/50">
          Last updated: 28 November 2026. This page is written in plain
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
          Questions about your subscription? Email us and we will answer in
          plain language.
        </p>
      </div>
  );
  if (userId) {
    return <DashboardLegalPage active="subscription-policy">{content}</DashboardLegalPage>;
  }
  return (
    <main className="dark min-h-screen bg-[#101010] text-white">
      {content}
    </main>
  );
}

export default function SubscriptionPolicyPage() {
  return (
    <Suspense
      fallback={<main className="dark min-h-screen bg-[#101010] text-white" />}
    >
      <SubscriptionPolicyContent />
    </Suspense>
  );
}
