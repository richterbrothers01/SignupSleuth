import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { auth } from "@clerk/nextjs/server";
import DashboardLegalPage from "@/components/dashboard/DashboardLegalPage";

export const metadata: Metadata = {
  title: "Chargebacks & Failed Payments Policy | SignupSleuth",
  description:
    "What happens if you ask your bank to reverse a payment, and how failed payments are handled.",
};

const SECTIONS: { heading: string; body: string[] }[] = [
  {
    heading: "1. Talk to us first",
    body: [
      "If something is wrong with a payment, email us before asking your bank for a chargeback. Most problems are fixed with a refund within 2 business days.",
    ],
  },
  {
    heading: "2. Chargebacks",
    body: [
      "If you ask your bank to reverse a payment, Paddle charges a $20 dispute fee, and your account may be paused while the dispute is open. If the dispute is decided against you, the fee is not refunded.",
    ],
  },
  {
    heading: "3. Failed payments",
    body: [
      "If your card is declined or expires, Paddle retries the payment over several days and emails you each time. Update your payment method from your account to keep Pro active.",
    ],
  },
  {
    heading: "4. Fraud",
    body: [
      "Payments made with stolen cards, or accounts used to redirect to phishing or spam pages, are closed without refund.",
    ],
  },
];

// The auth check reads runtime data (Clerk auth()), so it lives in this
// async component inside a Suspense boundary: with Cache Components on,
// dynamic data access outside Suspense fails the build at prerender time.
// Signed-in visitors see the app shell (sidebar stays, content animates
// in); signed-out visitors keep the public minimal layout. auth() is
// wrapped so a missing Clerk setup never breaks the public page.
async function ChargebacksContent() {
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
          Chargebacks &amp; Failed Payments Policy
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
          Questions about a payment? Email us and we will answer in plain
          language.
        </p>
      </div>
  );
  if (userId) {
    return <DashboardLegalPage active="chargebacks">{content}</DashboardLegalPage>;
  }
  return (
    <main className="dark min-h-screen bg-[#101010] text-white">
      {content}
    </main>
  );
}

export default function ChargebacksPage() {
  return (
    <Suspense
      fallback={<main className="dark min-h-screen bg-[#101010] text-white" />}
    >
      <ChargebacksContent />
    </Suspense>
  );
}
