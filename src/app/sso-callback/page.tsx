"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { HandleSSOCallback } from "@clerk/nextjs";
import AuthShell from "@/components/auth/auth-shell";

/**
 * The page Google and Apple send the user back to after sign-in/sign-up.
 * Clerk's HandleSSOCallback finishes the OAuth flow here: if a session was
 * created it goes to the dashboard; if the sign-up still needs information
 * (for example a username) it goes to /signup, where the finish form picks
 * it up; if a sign-in needs more verification it goes to /login.
 *
 * If Clerk never finishes (blocked cookies, dev-instance handshake
 * failure), do not spin forever: after 12s show a way back.
 */
export default function SSOCallbackPage() {
  const router = useRouter();
  const [stuck, setStuck] = useState(false);

  useEffect(() => {
    const timer = window.setTimeout(() => setStuck(true), 12_000);
    return () => window.clearTimeout(timer);
  }, []);

  return (
    <AuthShell
      title={
        <>
          One
          <br />
          moment
        </>
      }
      sub="Finishing your sign-in…"
    >
      <HandleSSOCallback
        navigateToApp={({ decorateUrl }) => {
          const destination = decorateUrl("/dashboard");
          if (destination.startsWith("http")) {
            window.location.href = destination;
            return;
          }
          router.push(destination);
        }}
        navigateToSignIn={() => router.push("/login")}
        navigateToSignUp={() => router.push("/signup")}
      />
      {stuck && (
        <p className="border border-red-500/40 bg-red-500/10 px-4 py-3 text-xs leading-relaxed text-red-300">
          This is taking too long. Your sign-in may not have finished.{" "}
          <Link href="/login" className="font-semibold underline">
            Go back to sign in
          </Link>{" "}
          and try again, or use email and password.
        </p>
      )}
    </AuthShell>
  );
}
