"use client";

import { useRouter } from "next/navigation";
import { HandleSSOCallback } from "@clerk/nextjs";
import AuthShell from "@/components/auth/auth-shell";

/**
 * The page Google and Apple send the user back to after sign-in/sign-up.
 * Clerk's HandleSSOCallback finishes the OAuth flow here: if a session was
 * created it goes to the dashboard; if the sign-up still needs information
 * (for example a username) it goes to /signup, where the finish form picks
 * it up; if a sign-in needs more verification it goes to /login.
 */
export default function SSOCallbackPage() {
  const router = useRouter();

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
    </AuthShell>
  );
}
