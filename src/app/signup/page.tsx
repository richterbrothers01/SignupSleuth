"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import Script from "next/script";
import { useRouter } from "next/navigation";
import { useAuth, useSignUp } from "@clerk/nextjs";
import { HugeiconsIcon } from "@hugeicons/react";
import { ViewIcon, ViewOffIcon } from "@hugeicons/core-free-icons";
import AuthShell, {
  AppleButton,
  AuthItem,
  GoogleButton,
  inputClassName,
  labelClassName,
} from "@/components/auth/auth-shell";
import OtpInput from "@/components/auth/otp-input";
import UsernameField from "@/components/auth/username-field";
import PasswordRules, {
  failedPasswordRules,
  passwordValid,
} from "@/components/auth/password-rules";
import PasswordStrength from "@/components/auth/password-strength";
import {
  NAME_ALLOWED_RE,
  NAME_MAX,
  nameError,
  normalizeName,
  usernameError,
} from "@/lib/username";
import { useStuckBusyReset } from "@/components/auth/use-stuck-busy";
import {
  generatedUsername,
  OAUTH_ONBOARDING_PENDING_KEY,
  OAUTH_ONBOARDING_STAGE_KEY,
} from "@/lib/oauth-onboarding";
import { useOtpAttempts } from "@/components/auth/use-otp-attempts";
import {
  friendlyClerkError,
  isClerkConfigured,
  isRateLimited,
  isVerificationExhausted,
} from "@/lib/clerk";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

declare global {
  interface Window {
    SignupSleuth?: {
      reportSignup: (attemptId?: string) => Promise<boolean>;
    };
  }
}

type OAuthStrategy = "oauth_google" | "oauth_apple";

function SignupForm() {
  const router = useRouter();
  const { signUp, fetchStatus } = useSignUp();
  const { isLoaded, isSignedIn } = useAuth();

  const [name, setName] = useState("");
  const [username, setUsername] = useState("");
  // true once the server confirms the username is free, false when taken,
  // null while it is still unknown or being checked.
  const [usernameAvailable, setUsernameAvailable] = useState<boolean | null>(
    null
  );
  const [finishUsernameAvailable, setFinishUsernameAvailable] = useState<
    boolean | null
  >(null);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  // Leaving the flow and coming back must never leave the button
  // stuck on "Creating account..." / "Verifying...".
  useStuckBusyReset(busy, () => setBusy(false));
  const otpAttempts = useOtpAttempts("signupsleuth-otp-signup", () => {
    void freshCodeAfterLock();
  });

  // Lock expired: Clerk's old verification is exhausted after that
  // many wrong tries, so prepare a fresh code automatically instead
  // of letting the user retry a dead code forever.
  async function freshCodeAfterLock() {
    setCode("");
    setError("");
    try {
      const { error: sendError } =
        await signUp.verifications.sendEmailCode();
      if (sendError) {
        setError(friendlyClerkError(sendError));
        return;
      }
      setNote("New code sent. Enter the fresh code from your email.");
    } catch (err) {
      setError(friendlyClerkError(err));
    }
  }

  // Email verification step, only shown when Clerk asks for it.
  const [needsVerification, setNeedsVerification] = useState(false);
  const [code, setCode] = useState("");

  // "Finish your account" step: shown when the user comes back from Google
  // or Apple and Clerk still needs a username before the account is done.
  const [finishMode, setFinishMode] = useState(false);
  const finishHandled = useRef(false);

  // Horizontal shake for the verification form, fired when the user types
  // a letter into the OTP boxes. Uses the Web Animations API so it can
  // re-fire on every letter without re-rendering or losing focus.
  const verifyFormRef = useRef<HTMLFormElement>(null);
  const shakeVerifyForm = () => {
    verifyFormRef.current?.animate(
      [
        { transform: "translateX(0)" },
        { transform: "translateX(-10px)" },
        { transform: "translateX(10px)" },
        { transform: "translateX(-6px)" },
        { transform: "translateX(6px)" },
        { transform: "translateX(0)" },
      ],
      { duration: 400, easing: "ease-in-out" }
    );
  };

  // True while a verification is running. The button is disabled while
  // busy, but a ref guard is what actually stops a double tap from
  // double-submitting the same code (each attempt counts toward Clerk's
  // rate limit).
  const verifyingRef = useRef(false);

  // True while this form is on screen. A sign-up that finishes after the
  // user already left (for example pressed Back) must not yank them to the
  // dashboard afterwards.
  const aliveRef = useRef(true);
  useEffect(() => {
    return () => {
      aliveRef.current = false;
    };
  }, []);

  useEffect(() => {
    if (isSignedIn) router.replace("/dashboard");
  }, [isSignedIn, router]);

  // If the user leaves mid-sign-up (for example presses Back from Google)
  // and comes back, the browser restores this page from its cache with the
  // button still stuck on "Creating account...". Reset the form so it can
  // be submitted again straight away.
  useEffect(() => {
    const onPageShow = (e: PageTransitionEvent) => {
      if (e.persisted) {
        setBusy(false);
        setError("");
        setNote("");
      }
    };
    window.addEventListener("pageshow", onPageShow);
    return () => window.removeEventListener("pageshow", onPageShow);
  }, []);

  // Handle the return from Google/Apple: finish a completed sign-up, or
  // show the username step when Clerk still needs it. A fresh visit has no
  // email on the sign-up yet, so the finish step only appears after OAuth.
  useEffect(() => {
    if (fetchStatus !== "idle" || !signUp || isSignedIn || finishHandled.current)
      return;
    const extError = signUp.verifications?.externalAccount?.error;
    if (extError) {
      setError(friendlyClerkError(extError));
      finishHandled.current = true;
      return;
    }
    if (signUp.status === "complete") {
      finishHandled.current = true;
      // Brand-new OAuth account: dashboard slide blocks ask for
      // username, then password (see OAuthOnboarding).
      if (signUp.verifications?.externalAccount) {
        try {
          window.localStorage.setItem(OAUTH_ONBOARDING_PENDING_KEY, "1");
          window.localStorage.setItem(OAUTH_ONBOARDING_STAGE_KEY, "username");
        } catch {
          // Dashboard also catches brand-new OAuth accounts by age.
        }
      }
      void finalizeAndGo();
      return;
    }
    if (signUp.status === "missing_requirements" && signUp.emailAddress) {
      finishHandled.current = true;
      if (signUp.firstName)
        setName(
          signUp.firstName
            .replace(NAME_ALLOWED_RE, "")
            .replace(/ {2,}/g, " ")
            .trim()
            .slice(0, NAME_MAX)
        );
      // Continue with Google/Apple lands on the dashboard directly
      // (30 Dec 2026): Clerk needs a username to complete, so fill a
      // generated one now and let the dashboard slide blocks ask the
      // user to set their real username, then a password.
      void autoFinishOAuth();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fetchStatus, isSignedIn, signUp?.status, signUp?.emailAddress]);

  /**
   * Finish a Google/Apple sign-up without stopping the user: fill a
   * generated username (retrying on collision), flag the dashboard
   * onboarding blocks, and go straight to the dashboard. Only if
   * every attempt fails does the manual finish form appear.
   */
  const autoFinishOAuth = async () => {
    const cleanName = (signUp.firstName ?? "")
      .replace(NAME_ALLOWED_RE, "")
      .replace(/ {2,}/g, " ")
      .trim()
      .slice(0, NAME_MAX);
    for (let attempt = 0; attempt < 5; attempt++) {
      const candidate = generatedUsername(
        signUp.emailAddress,
        Date.now() + attempt * 7919
      );
      const { error: updateError } = await signUp.update({
        ...(nameError(cleanName) === null ? { firstName: cleanName } : {}),
        username: candidate,
      });
      if (updateError) continue;
      if (signUp.status === "complete") {
        try {
          window.localStorage.setItem(OAUTH_ONBOARDING_PENDING_KEY, "1");
          window.localStorage.setItem(OAUTH_ONBOARDING_STAGE_KEY, "username");
        } catch {
          // Dashboard also catches brand-new OAuth accounts by age.
        }
        await finalizeAndGo();
        return;
      }
      break;
    }
    // Auto-finish could not complete (e.g. Clerk wants an email code):
    // fall back to the manual finish form instead of stalling.
    setFinishMode(true);
  };

  /** Activate the finished sign-up and go to the dashboard. */
  const finalizeAndGo = async () => {
    if (!aliveRef.current) return false;
    const { error: finError } = await signUp.finalize({
      navigate: async ({ decorateUrl }) => {
        // Dogfood: report this signup to SignupSleuth itself before
        // leaving, so the fetch is not cancelled by navigation. The
        // snippet no-ops when no ss_ref code was stored, and clears
        // the code on success so auto-detect cannot double-report.
        try {
          // One attemptId for this signup, shared with the dashboard
          // OAuth report, so the server dedupes to exactly one row
          // even if both paths fire.
          let attemptId = window.localStorage.getItem("ss_attempt_id");
          if (!attemptId) {
            attemptId = window.crypto.randomUUID();
            window.localStorage.setItem("ss_attempt_id", attemptId);
          }
          const reported = await Promise.race([
            window.SignupSleuth?.reportSignup(attemptId) ??
              Promise.resolve(false),
            new Promise<boolean>((resolve) =>
              window.setTimeout(() => resolve(false), 2000)
            ),
          ]);
          if (!reported) {
            // Fallback: snippet missing/blocked/timed out, but a code
            // was captured (URL, localStorage from any landing page,
            // or the ss_ref cookie). Report directly, same-origin.
            // Clearing the code on success keeps snippet auto-detect
            // from double-reporting (it reads the same storage).
            const code =
              new URLSearchParams(window.location.search).get("ss_ref") ||
              window.localStorage.getItem("ss_ref") ||
              document.cookie
                .split("; ")
                .find((row) => row.startsWith("ss_ref="))
                ?.split("=")[1];
            if (code) {
              const res = await fetch("/api/signups", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ code, source: "link", attemptId }),
                keepalive: true,
              });
              if (res.ok) {
                window.localStorage.removeItem("ss_ref");
                window.localStorage.removeItem("ss_attempt_id");
              }
            }
          }
        } catch {
          // Attribution must never block entering the dashboard.
        }
        router.push(decorateUrl("/dashboard"));
      },
    });
    if (finError) {
      setError(friendlyClerkError(finError));
      return false;
    }
    return true;
  };

  // Name: strip specials as typed, cap at 20 characters.
  const handleNameChange = (raw: string) => {
    setName(raw.replace(NAME_ALLOWED_RE, "").replace(/ {2,}/g, " ").slice(0, NAME_MAX));
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setNote("");
    const nameProblem = nameError(name);
    if (nameProblem) {
      setError(nameProblem);
      return;
    }
    const cleanUsername = username.trim();
    const usernameProblem = usernameError(cleanUsername);
    if (usernameProblem) {
      setError(usernameProblem);
      return;
    }
    if (usernameAvailable === false) {
      setError(
        "That username is taken. Pick one of the suggestions, or another one."
      );
      return;
    }
    if (usernameAvailable === null) {
      setError("Still checking that username. Wait a second and try again.");
      return;
    }
    if (!EMAIL_RE.test(email.trim())) {
      setError("That email does not look right.");
      return;
    }
    if (!passwordValid(password)) {
      setError(
        `Password needs: ${failedPasswordRules(password).join(", ")}.`
      );
      return;
    }
    setBusy(true);
    try {
      const { error: createError } = await signUp.create({
        firstName: normalizeName(name),
        username: cleanUsername,
        emailAddress: email.trim(),
        password,
      });
      if (createError) {
        // A breached password lands here: the message says so plainly,
        // the user stays on the password step, the password field is
        // left untouched so it can be edited in place, and the flow
        // never advances to OTP until signUp.create succeeds.
        setError(friendlyClerkError(createError));
        return;
      }
      if (signUp.status === "complete") {
        await finalizeAndGo();
        return;
      }
      // Clerk wants the email verified first. Send the code and ask for it.
      const { error: sendError } =
        await signUp.verifications.sendEmailCode();
      if (sendError) {
        setError(friendlyClerkError(sendError));
        return;
      }
      setNeedsVerification(true);
      setNote("We sent a code to your email. Enter it below to finish.");
    } catch (err) {
      setError(friendlyClerkError(err));
    } finally {
      setBusy(false);
    }
  };

  /** Verify the 6-digit email code. Called ONLY by the form button —
   *  the OTP input never verifies on its own. */
  const verifyWithCode = async (codeToVerify: string) => {
    if (verifyingRef.current) return;
    setError("");
    setNote("");
    if (codeToVerify.trim().length < 6) {
      setError("Enter the 6-digit code from your email.");
      return;
    }
    if (!otpAttempts.recordAttempt()) {
      // Single lockout message: the inline countdown under the boxes
      // (plus the button timer). No second error box.
      return;
    }
    verifyingRef.current = true;
    setBusy(true);
    try {
      const { error: verifyError } =
        await signUp.verifications.verifyEmailCode({
          code: codeToVerify.trim(),
        });
      if (verifyError) {
        if (isVerificationExhausted(verifyError) || isRateLimited(verifyError)) {
          // Clerk exhausted this code (about 3 wrong tries). One
          // message only: the 30-second countdown. Input and button
          // stay disabled; on expiry a fresh code is auto-sent and
          // the boxes clear (freshCodeAfterLock).
          setCode("");
          setError("");
          setNote("");
          otpAttempts.lockFor(30);
          return;
        }
        setError(friendlyClerkError(verifyError));
        return;
      }
      if (signUp.status === "complete") {
        otpAttempts.resetAttempts();
        await finalizeAndGo();
      } else {
        setError("That code did not work. Check your email and try again.");
      }
    } catch (err) {
      if (isVerificationExhausted(err) || isRateLimited(err)) {
        setCode("");
        setError("");
        setNote("");
        otpAttempts.lockFor(30);
      } else {
        setError(friendlyClerkError(err));
      }
    } finally {
      verifyingRef.current = false;
      setBusy(false);
    }
  };

  const verify = (e: React.FormEvent) => {
    e.preventDefault();
    void verifyWithCode(code);
  };

  /** Send a fresh code to the same email. */
  const resendCode = async () => {
    setError("");
    setNote("");
    setCode("");
    setBusy(true);
    try {
      const { error: sendError } =
        await signUp.verifications.sendEmailCode();
      if (sendError) {
        setError(friendlyClerkError(sendError));
        return;
      }
      otpAttempts.resetAttempts();
      setNote("New code sent. Check your email.");
    } catch (err) {
      setError(friendlyClerkError(err));
    } finally {
      setBusy(false);
    }
  };

  /** Finish a Google/Apple sign-up that still needs a username. */
  const finishOAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setNote("");
    const nameProblem = nameError(name);
    if (nameProblem) {
      setError(nameProblem);
      return;
    }
    const cleanUsername = username.trim();
    const usernameProblem = usernameError(cleanUsername);
    if (usernameProblem) {
      setError(usernameProblem);
      return;
    }
    if (finishUsernameAvailable === false) {
      setError(
        "That username is taken. Pick one of the suggestions, or another one."
      );
      return;
    }
    if (finishUsernameAvailable === null) {
      setError("Still checking that username. Wait a second and try again.");
      return;
    }
    setBusy(true);
    try {
      const { error: updateError } = await signUp.update({
        firstName: normalizeName(name),
        username: cleanUsername,
      });
      if (updateError) {
        setError(friendlyClerkError(updateError));
        return;
      }
      if (signUp.status === "complete") {
        await finalizeAndGo();
        return;
      }
      // Google's email is already verified, so this should not happen, but
      // if Clerk still wants a code, show that step instead of stalling.
      const { error: sendError } =
        await signUp.verifications.sendEmailCode();
      if (sendError) {
        setError(friendlyClerkError(sendError));
        return;
      }
      setNeedsVerification(true);
      setNote("We sent a code to your email. Enter it below to finish.");
    } catch (err) {
      setError(friendlyClerkError(err));
    } finally {
      setBusy(false);
    }
  };

  const oauth = async (strategy: OAuthStrategy) => {
    setError("");
    setNote("");
    setBusy(true);
    const provider = strategy === "oauth_google" ? "Google" : "Apple";
    // Absolute URLs: Clerk's dev instance validates the redirect origin,
    // and a relative path can be rejected/hang silently on a new host
    // (sign.upsleuth.workers.dev). Never sit stuck: if Clerk neither
    // redirects nor errors within 15s, surface an error and reset.
    let settled = false;
    const watchdog = window.setTimeout(() => {
      if (settled) return;
      settled = true;
      console.error(`[auth] ${provider} SSO did not redirect within 15s`);
      setError(
        `${provider} sign-in did not respond. Check your connection and try again, or use email and password.`
      );
      setBusy(false);
    }, 15_000);
    try {
      // Clear any stale attempt first: sso() reuses an existing
      // sign-in/sign-up resource, and a leftover needs_identifier
      // attempt makes it resolve without starting OAuth (no redirect).
      await signUp.reset();
      const { error: ssoError } = await signUp.sso({
        strategy,
        redirectUrl: "/dashboard",
        redirectCallbackUrl: "/sso-callback",
      });
      if (settled) return;
      if (ssoError) {
        settled = true;
        window.clearTimeout(watchdog);
        console.error(`[auth] ${provider} SSO error`, ssoError);
        setError(
          friendlyClerkError(ssoError)
        );
        setBusy(false);
        return;
      }
      // Success means Clerk created the verification and should navigate
      // to the provider. On the workers.dev host that navigation does
      // not happen (sso() resolves with no error and the page stays), so
      // navigate manually to the verification redirect URL Clerk
      // returned. Assigning the same URL Clerk would use is harmless
      // on hosts where its own navigation works.
      const verification = signUp.verifications.externalAccount;
      const redirectURL = verification?.externalVerificationRedirectURL;
      console.error(
        `[auth] ${provider} SSO returned`,
        { status: signUp.status, verificationStatus: verification?.status, hasRedirectURL: Boolean(redirectURL) }
      );
      if (redirectURL) {
        window.location.assign(redirectURL.toString());
        return;
      }
      settled = true;
      window.clearTimeout(watchdog);
      setError(
        `${provider} sign-in could not start. Try again, or use email and password.`
      );
      setBusy(false);
    } catch (err) {
      if (settled) return;
      settled = true;
      window.clearTimeout(watchdog);
      console.error(`[auth] ${provider} SSO threw`, err);
      setError(friendlyClerkError(err));
      setBusy(false);
    }
  };

  if (isSignedIn) return null;

  const errorBox = error ? (
    <AuthItem>
      <p className="border border-red-500/40 bg-red-500/10 px-4 py-3 text-xs leading-relaxed text-red-300">
        {error}
      </p>
    </AuthItem>
  ) : null;

  const noteBox = note ? (
    <AuthItem>
      <p className="border border-primary/40 bg-primary/10 px-4 py-3 text-xs leading-relaxed text-primary">
        {note}
      </p>
    </AuthItem>
  ) : null;

  if (needsVerification) {
    return (
      <>
        <form ref={verifyFormRef} onSubmit={verify} className="flex flex-col gap-5">
          <AuthItem>
            <div className="flex flex-col items-center gap-3">
              <span className={labelClassName}>Enter OTP</span>
              <OtpInput
                length={6}
                value={code}
                onChange={setCode}
                onInvalidInput={shakeVerifyForm}
                disabled={busy || !isLoaded || otpAttempts.locked}
                autoFocus
              />
              <p className="text-center text-[12px] text-white/40">
                We sent a 6-digit code to {email.trim()}. Enter it, then
                tap Verify and create account.
              </p>
              {otpAttempts.locked && (
                <p className="text-center text-[12px] font-medium text-red-300" role="alert">
                  {otpAttempts.lockMessage}
                </p>
              )}
            </div>
          </AuthItem>

          {!otpAttempts.locked && errorBox}
          {!otpAttempts.locked && noteBox}

          <AuthItem>
            <div className="mt-2">
              <button
                type="submit"
                disabled={busy || !isLoaded || otpAttempts.locked}
                className="w-full rounded-md bg-[#A3FF12] py-3 text-[14px] font-medium text-[#101010] transition-all duration-200 hover:bg-[#8fe600] active:scale-[0.98] disabled:opacity-50"
              >
                {busy
                  ? "Verifying..."
                  : otpAttempts.locked
                    ? `Try again after ${otpAttempts.secondsLeft}s`
                    : "Verify and create account"}
              </button>
            </div>
          </AuthItem>
        </form>

        <AuthItem>
          <div className="mt-6 text-center text-[14px] text-white/50">
            Didn&apos;t get the code?{" "}
            <button
              type="button"
              onClick={() => void resendCode()}
              disabled={busy || !isLoaded || otpAttempts.locked}
              className="font-semibold text-white underline decoration-white/60 underline-offset-4 transition-colors duration-200 hover:text-primary hover:decoration-primary disabled:opacity-50"
            >
              Resend code
            </button>
          </div>
        </AuthItem>

        <AuthItem>
          <div className="mt-10 text-center text-[14px] text-white/50">
            <button
              type="button"
              onClick={() => {
                setBusy(false);
                setNeedsVerification(false);
                setCode("");
                setError("");
                setNote("");
              }}
              className="font-semibold text-white underline decoration-white/60 underline-offset-4 transition-colors duration-200 hover:text-primary hover:decoration-primary"
            >
              Back to sign up
            </button>
          </div>
        </AuthItem>
      </>
    );
  }

  if (finishMode) {
    return (
      <>
        <form onSubmit={finishOAuth} className="flex flex-col gap-5">
          <AuthItem>
            <p className="border border-primary/40 bg-primary/10 px-4 py-3 text-xs leading-relaxed text-primary">
              Signing up as {signUp.emailAddress}. One last step: pick a
              username and your account is done.
            </p>
          </AuthItem>

          <AuthItem>
            <div className="flex flex-col gap-2">
              <label htmlFor="finish-name" className={labelClassName}>
                Name
              </label>
              <input
                id="finish-name"
                type="text"
                value={name}
                onChange={(e) => handleNameChange(e.target.value)}
                placeholder="Your name"
                autoComplete="name"
                maxLength={NAME_MAX}
                className={inputClassName}
              />
            </div>
          </AuthItem>

          <AuthItem>
            <UsernameField
              id="finish-username"
              value={username}
              onChange={setUsername}
              onAvailabilityChange={setFinishUsernameAvailable}
            />
          </AuthItem>

          {errorBox}
          {noteBox}

          <AuthItem>
            <div className="mt-2">
              <button
                type="submit"
                disabled={busy || !isLoaded}
                className="w-full rounded-md bg-[#A3FF12] py-3 text-[14px] font-medium text-[#101010] transition-all duration-200 hover:bg-[#8fe600] active:scale-[0.98] disabled:opacity-50"
              >
                {busy ? "Finishing…" : "Finish creating account"}
              </button>
            </div>
          </AuthItem>
        </form>

        <AuthItem>
          <div className="mt-10 text-center text-[14px] text-white/50">
            <button
              type="button"
              onClick={() => {
                setBusy(false);
                setFinishMode(false);
                setError("");
                setNote("");
              }}
              className="font-semibold text-white underline decoration-white/60 underline-offset-4 transition-colors duration-200 hover:text-primary hover:decoration-primary"
            >
              Back to sign up
            </button>
          </div>
        </AuthItem>
      </>
    );
  }

  return (
    <>
      <form onSubmit={submit} className="flex flex-col gap-5">
        <AuthItem>
          <div className="flex flex-col gap-2">
            <label htmlFor="name" className={labelClassName}>
              Name
            </label>
            <input
              id="name"
              type="text"
              value={name}
              onChange={(e) => handleNameChange(e.target.value)}
              placeholder="Your name"
              autoComplete="name"
              maxLength={NAME_MAX}
              className={inputClassName}
            />
            <p className="text-[12px] text-white/40">
              3 to 20 characters, letters and numbers only. No special
              characters.
            </p>
          </div>
        </AuthItem>

        <AuthItem>
          <UsernameField
            id="username"
            value={username}
            onChange={setUsername}
            onAvailabilityChange={setUsernameAvailable}
          />
        </AuthItem>

        <AuthItem>
          <div className="flex flex-col gap-2">
            <label htmlFor="email" className={labelClassName}>
              Email
            </label>
            <input
              id="email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              autoComplete="email"
              className={inputClassName}
            />
          </div>
        </AuthItem>

        <AuthItem>
          <div className="flex flex-col gap-2">
            <label htmlFor="password" className={labelClassName}>
              Password
            </label>
            <div className="relative">
              <input
                id="password"
                type={showPassword ? "text" : "password"}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="At least 8 characters"
                autoComplete="new-password"
                className={`${inputClassName} pr-10`}
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                aria-label={showPassword ? "Hide password" : "Show password"}
                className="absolute inset-y-0 right-0 flex items-center pr-3 text-white/40 transition-colors duration-200 hover:text-white"
              >
                <HugeiconsIcon
                  icon={showPassword ? ViewIcon : ViewOffIcon}
                  className="size-5"
                />
              </button>
            </div>
            <PasswordStrength password={password} />
            <PasswordRules password={password} />
          </div>
        </AuthItem>

        {errorBox}
        {noteBox}

        <AuthItem>
          <div className="mt-2">
            <button
              type="submit"
              disabled={busy || !isLoaded}
              className="w-full rounded-md bg-[#A3FF12] py-3 text-[14px] font-medium text-[#101010] transition-all duration-200 hover:bg-[#8fe600] active:scale-[0.98] disabled:opacity-50"
            >
              {busy ? "Creating account..." : "Create account"}
            </button>
          </div>
        </AuthItem>
      </form>

      <AuthItem className="ss-auth-oauth">
        <div className="mt-4 flex flex-col gap-3">
          <GoogleButton
            label="Continue with Google"
            disabled={busy || !isLoaded}
            onClick={() => oauth("oauth_google")}
          />
          <AppleButton
            label="Continue with Apple"
            disabled={busy || !isLoaded}
            onClick={() => oauth("oauth_apple")}
          />
        </div>
      </AuthItem>

      <AuthItem>
        <p className="mt-6 text-center text-[13px] text-white/40">
          Free for 15 links, no card required.
        </p>
      </AuthItem>

      <AuthItem>
        <div className="mt-10 text-center text-[14px] text-white/50">
          Already have an account?{" "}
          <Link
            href="/login"
            className="font-semibold text-white underline decoration-white/60 underline-offset-4 transition-colors duration-200 hover:text-primary hover:decoration-primary"
          >
            Log in
          </Link>
        </div>
      </AuthItem>
    </>
  );
}

/** Shown when the Clerk keys are missing: honest, no fake account. */
function NotConfigured() {
  return (
    <AuthItem>
      <p className="border border-primary/40 bg-primary/10 px-4 py-3 text-xs leading-relaxed text-primary">
        Sign-up is not connected yet. The Clerk keys are missing, so this
        form cannot create an account. Add the keys and reload the page.
      </p>
    </AuthItem>
  );
}

export default function SignupPage() {
  const configured = isClerkConfigured;
  const title = (
    <>
      Create your
      <br />
      free account
    </>
  );
  const sub = configured
    ? "Free for 15 links. No card required."
    : "Sign-up is not connected yet.";

  return (
    <>
      {/* Dogfood: SignupSleuth's own one-line snippet, exactly as
          customers install it. It stores ss_ref from the URL and
          reports the signup (see finalizeAndGo). */}
      <Script
        src="https://sign.upsleuth.workers.dev/snippet.js"
        strategy="afterInteractive"
      />
      <AuthShell title={title} sub={sub}>
        {configured ? <SignupForm /> : <NotConfigured />}
      </AuthShell>
    </>
  );
}
