import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { auth } from "@clerk/nextjs/server";
import DashboardLegalPage from "@/components/dashboard/DashboardLegalPage";

export const metadata: Metadata = {
  title: "Taxes & Extra Fees Disclosure | SignupSleuth",
  description:
    "How tax is handled on your SignupSleuth order, and the fees your bank may add.",
};

const SECTIONS: { heading: string; body: string[] }[] = [
  {
    heading: "1. Tax is handled by Paddle",
    body: [
      "Paddle is the merchant of record, so Paddle calculates, collects, and pays the sales tax, VAT, and GST on your order wherever the law requires it.",
    ],
  },
  {
    heading: "2. The price you see is the price you pay",
    body: [
      "The price shown at checkout includes any tax that applies. SignupSleuth does not add any fee on top of the plan price.",
    ],
  },
  {
    heading: "3. No extra fees from us",
    body: [
      "There are no setup fees, no per-link fees, and no hidden charges. Pro is one flat price a month for your region.",
    ],
  },
  {
    heading: "4. Your bank may charge you",
    body: [
      "If you pay in a currency your bank does not use, your bank may add its own currency conversion fee. That fee is your bank's, not ours, and we cannot refund it.",
    ],
  },
];

// The auth check reads runtime data (Clerk auth()), so it lives in this
// async component inside a Suspense boundary: with Cache Components on,
// dynamic data access outside Suspense fails the build at prerender time.
// Signed-in visitors see the app shell (sidebar stays, content animates
// in); signed-out visitors keep the public minimal layout. auth() is
// wrapped so a missing Clerk setup never breaks the public page.
async function TaxesContent() {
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
          Taxes &amp; Extra Fees Disclosure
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
          Questions about tax? Email us and we will answer in plain language.
        </p>
      </div>
  );
  if (userId) {
    return <DashboardLegalPage active="taxes">{content}</DashboardLegalPage>;
  }
  return (
    <main className="dark min-h-screen bg-[#101010] text-white">
      {content}
    </main>
  );
}

export default function TaxesPage() {
  return (
    <Suspense
      fallback={<main className="dark min-h-screen bg-[#101010] text-white" />}
    >
      <TaxesContent />
    </Suspense>
  );
}
