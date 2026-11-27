import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { auth } from "@clerk/nextjs/server";
import DashboardLegalPage from "@/components/dashboard/DashboardLegalPage";

export const metadata: Metadata = {
  title: "Privacy Policy | SignupSleuth",
  description:
    "What SignupSleuth collects, how it is used, who else sees it, how long it is kept, and how to delete it.",
};

const SECTIONS: { heading: string; body: string[] }[] = [
  {
    heading: "What data is collected",
    body: [
      "Account email: the email address you sign up with, used to identify your account and to contact you about the service.",
      "Links: the destination URL, post name, and channel for every short link you create.",
      "Clicks: when a short link is clicked, we record the click, the link it belongs to, and the time. We do not record the name or identity of the person who clicked.",
      "Signups: when someone signs up through your link, we record the signup, the link it came from, and the time. A signup recorded through the where did you hear about us field is stored with the answer you gave, and a signup with no traceable source is stored as Unknown, never hidden.",
      "Attribution cookie: when someone clicks a short link, we set a cookie called ss_ref on the redirect. It holds only the short link code, so a later signup can be traced back to the post that brought it.",
    ],
  },
  {
    heading: "How it is used",
    body: [
      "Your data is used to run the service: to redirect clicks, to show you which post brought each signup, and to keep your links working.",
      "Your email is used for account messages, such as signup pings you turn on, and for important service notices. We do not sell your data, and we do not use it for advertising.",
      "Aggregated, anonymous counts, such as total clicks across the service, may be used to understand how the service performs. These counts never identify you or your visitors.",
    ],
  },
  {
    heading: "Third parties",
    body: [
      "Clerk handles sign in and accounts. It stores your account details on our behalf.",
      "Supabase stores your links, clicks, and signups. It is the database behind the dashboard.",
      "Resend sends emails, such as signup pings, only when you turn them on. No email is sent unless you ask for it.",
      "These providers only receive the data they need to do their job, and they are bound by their own privacy policies and by contract not to use your data for anything else.",
    ],
  },
  {
    heading: "Data retention and deletion",
    body: [
      "Links, clicks, and signups are kept while your account is active, so your dashboard keeps its history.",
      "You can delete a link at any time, and its clicks and signups are deleted with it.",
      "You can ask us to delete your whole account and all of its data. Once deleted, it cannot be recovered. Backups may keep a copy for up to 30 days before it is removed.",
    ],
  },
];

// The auth check reads runtime data (Clerk auth()), so it lives in this
// async component inside a Suspense boundary: with Cache Components on,
// dynamic data access outside Suspense fails the build at prerender time.
// Signed-in visitors see the app shell (sidebar stays, content animates
// in); signed-out visitors keep the public minimal layout. auth() is
// wrapped so a missing Clerk setup never breaks the public page.
async function PrivacyContent() {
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
          Privacy Policy
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-white/50">
          Last updated: 27 November 2026. Short version: we collect what the
          service needs to trace signups to posts, nothing more, and we never
          sell it.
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

          <section id="cookies">
            <h2 className="text-lg font-bold tracking-tight text-primary">
              Cookies
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-white/70">
              SignupSleuth uses one cookie: ss_ref. It is set when someone
              clicks one of your short links, and it holds only the short
              link code. When that person signs up later, the cookie tells us
              which post brought them, so the signup is traced instead of
              showing up as Unknown.
            </p>
            <p className="mt-2 text-sm leading-relaxed text-white/70">
              The cookie lasts 30 days, works across the whole site, and is
              sent only over the same site, so other sites cannot read it. It
              holds no name, no email, and no browsing history. If a visitor
              blocks or clears cookies, the link still works and the click
              still counts, but a later signup cannot be traced to the post
              and is shown as Unknown.
            </p>
            <p className="mt-2 text-sm leading-relaxed text-white/70">
              We do not use advertising cookies, and we do not use cookies to
              track visitors across other sites.
            </p>
          </section>
        </div>
        <p className="mt-10 border-t border-white/10 pt-5 text-xs text-white/40">
          Questions about your data, or want it deleted? Email us and we will
          handle it.
        </p>
      </div>
  );
  if (userId) {
    return <DashboardLegalPage active="privacy">{content}</DashboardLegalPage>;
  }
  return (
    <main className="dark min-h-screen bg-[#101010] text-white">
      {content}
    </main>
  );
}

export default function PrivacyPage() {
  return (
    <Suspense
      fallback={<main className="dark min-h-screen bg-[#101010] text-white" />}
    >
      <PrivacyContent />
    </Suspense>
  );
}
