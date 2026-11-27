import type { Metadata } from "next";
import { Inter, JetBrains_Mono } from "next/font/google";
import { ClerkProvider } from "@clerk/nextjs";
import "./globals.css";
import CookieBanner from "@/components/cookie-banner";
import MobileGate from "@/components/MobileGate";

const inter = Inter({
  variable: "--font-sans",
  subsets: ["latin"],
});

const jetbrainsMono = JetBrains_Mono({
  variable: "--font-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "SignupSleuth | Know which post brought each signup",
  description:
    "SignupSleuth gives every post its own link and shows you a plain list of which post brought each signup. No dashboard, no setup, no guessing.",
  icons: {
    icon: "/logo-s-trail.svg",
  },
};

// Runs before first paint: reads the saved theme so the page never flashes
// the wrong theme. Dark is the default when nothing is saved. "system"
// follows the device's prefers-color-scheme.
const themeScript = `(function(){try{var t=localStorage.getItem('signupsleuth-theme');if(t!=='light'&&t!=='dark'&&t!=='system')t='dark';var e=t==='system'?(window.matchMedia('(prefers-color-scheme: light)').matches?'light':'dark'):t;document.documentElement.setAttribute('data-theme',e);}catch(e){document.documentElement.setAttribute('data-theme','dark');}})();`;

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
      {children}
      <CookieBanner />
      <MobileGate />
    </>
  );

  return (
    <html lang="en" data-theme="dark" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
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
          </ClerkProvider>
        ) : (
          body
        )}
      </body>
    </html>
  );
}
