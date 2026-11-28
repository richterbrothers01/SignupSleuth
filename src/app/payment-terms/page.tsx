import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { auth } from "@clerk/nextjs/server";
import DashboardLegalPage from "@/components/dashboard/DashboardLegalPage";

export const metadata: Metadata = {
  title: "Payment & Billing Terms | SignupSleuth",
  description:
    "What Pro costs in your region, who charges you, when you are charged, and what happens if a payment fails.",
};

const SECTIONS: { heading: string; body: string[] }[] = [
  {
    heading: "1. What you pay for",
    body: [
      "Pro costs $9 a month in the United States, ₹99 a month in India, and A$14 a month in Australia. The free plan costs nothing and includes 15 links. Prices are per month, per account.",
    ],
  },
  {
    heading: "2. Who charges you",
    body: [
      "Payments are processed by Paddle, the merchant of record for your order. Paddle handles your payment, tax, and refunds. The charge on your statement will show Paddle, not SignupSleuth.",
    ],
  },
  {
    heading: "3. When you are charged",
    body: [
      "You are charged on the day you start Pro, and then on the same date each month while your subscription is active.",
    ],
  },
  {
    heading: "4. Payment methods",
    body: [
      "We accept cards and PayPal through Paddle's checkout. We never see or store your card number.",
    ],
  },
  {
    heading: "5. Failed payments",
    body: [
      "If a payment fails, Paddle will retry it and email you. If it keeps failing, Pro pauses and your account moves back to the free plan. Your first 15 links keep working.",
    ],
  },
];

// The auth check reads runtime data (Clerk auth()), so it lives in this
// async component inside a Suspense boundary: with Cache Components on,
// dynamic data access outside Suspense fails the build at prerender time.
// Signed-in visitors see the app shell (sidebar stays, content animates
// in); signed-out visitors keep the public minimal layout. auth() is
// wrapped so a missing Clerk setup never breaks the public page.
async function PaymentTermsContent() {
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
          Payment &amp; Billing Terms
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
          Questions about payments? Email us and we will answer in plain
          language.
        </p>
      </div>
  );
  if (userId) {
    return <DashboardLegalPage active="payment-terms">{content}</DashboardLegalPage>;
  }
  return (
    <main className="dark min-h-screen bg-[#101010] text-white">
      {content}
    </main>
  );
}

export default function PaymentTermsPage() {
  return (
    <Suspense
      fallback={<main className="dark min-h-screen bg-[#101010] text-white" />}
    >
      <PaymentTermsContent />
    </Suspense>
  );
}
