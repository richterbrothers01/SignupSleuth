"use client";

import { Suspense, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useAuth, useSignIn, useSignUp } from "@clerk/nextjs";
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
import PasswordRules, {
  failedPasswordRules,
  passwordValid,
} from "@/components/auth/password-rules";
import PasswordStrength from "@/components/auth/password-strength";
import {
  friendlyClerkError,
  isClerkConfigured,
  isRateLimited,
  isVerificationExhausted,
} from "@/lib/clerk";
import { useStuckBusyReset } from "@/components/auth/use-stuck-busy";
import { useOtpAttempts } from "@/components/auth/use-otp-attempts";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const REMEMBER_KEY = "signupsleuth-remember";

type OAuthStrategy = "oauth_google" | "oauth_apple";

function LoginForm() {
  const router = useRouter();
  const { signIn } = useSignIn();
  const { signUp } = useSignUp();
  const { isLoaded, isSignedIn } = useAuth();

  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  // Read the saved preference during init, not in an effect.
  const [remember, setRemember] = useState<boolean>(() => {
    if (typeof window === "undefined") return true;
    try {
      const stored = window.localStorage.getItem(REMEMBER_KEY);
      return stored === null ? true : stored === "1";
    } catch {
      return true;
    }
  });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  // Leaving the sign-in menu/flow and coming back must never leave
  // the button stuck on "Signing in...": reset on pageshow, focus,
  // tab-visible, and after a 30s ceiling.
  useStuckBusyReset(busy, () => setBusy(false));
  const otpAttempts = useOtpAttempts("signupsleuth-otp-reset", () => {
    void freshResetCodeAfterLock();
  });

  // Lock expired: the old reset verification is exhausted, prepare a
  // fresh code automatically so retrying works.
  async function freshResetCodeAfterLock() {
    setResetCode("");
    setError("");
    try {
      let { error: sendError } =
        await signIn.resetPasswordEmailCode.sendCode();
      if (sendError) {
        const { error: createError } = await signIn.create({
          identifier: identifier.trim(),
        });
        if (!createError) {
          ({ error: sendError } =
            await signIn.resetPasswordEmailCode.sendCode());
        }
      }
      if (sendError) {
        setError(friendlyClerkError(sendError));
        return;
      }
      setResetNote("New code sent. Enter the fresh code from your email.");
    } catch (err) {
      setError(friendlyClerkError(err));
    }
  }

  // Forgot password flow: send a reset code, then code + new password.
  const [resetMode, setResetMode] = useState(false);
  const [resetSent, setResetSent] = useState(false);
  const [resetCode, setResetCode] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [resetNote, setResetNote] = useState("");

  // Horizontal shake for the reset form, fired when the user types a
  // letter into the OTP boxes. Web Animations API: re-fires per letter
  // without re-rendering or losing focus.
  const resetFormRef = useRef<HTMLFormElement>(null);
  const shakeResetForm = () => {
    resetFormRef.current?.animate(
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

  const finalizeHandled = useRef(false);

  // True while a password reset is running. The button is disabled while
  // busy, but a ref guard is what actually stops a double tap from
  // double-submitting the same code (each attempt counts toward Clerk's
  // rate limit).
  const resettingRef = useRef(false);

  // True while this form is on screen. A sign-in that finishes after the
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

  // If the user leaves mid-sign-in (for example presses Back from Google)
  // and comes back, the browser restores this page from its cache with the
  // button still stuck on "Signing in...". Reset the form so it can be
  // submitted again straight away.
  useEffect(() => {
    const onPageShow = (e: PageTransitionEvent) => {
      if (e.persisted) {
        setBusy(false);
        setError("");
      }
    };
    window.addEventListener("pageshow", onPageShow);
    return () => window.removeEventListener("pageshow", onPageShow);
  }, []);

  // Handle the return from Google/Apple: if the sign-in finished on
  // Clerk's side, activate the session and go to the dashboard instead of
  // leaving the user on this page with nothing happening.
  useEffect(() => {
    if (!isLoaded || !signIn || isSignedIn || finalizeHandled.current) return;
    if (signIn.status === "complete") {
      finalizeHandled.current = true;
      void finalizeAndGo();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isLoaded, isSignedIn, signIn?.status]);

  const toggleRemember = (checked: boolean) => {
    setRemember(checked);
    try {
      window.localStorage.setItem(REMEMBER_KEY, checked ? "1" : "0");
    } catch {
      // Storage unavailable. Nothing else to do.
    }
  };

  /** Activate the finished sign-in and go to the dashboard. */
  const finalizeAndGo = async () => {
    if (!aliveRef.current) return false;
    const { error: finError } = await signIn.finalize({
      navigate: async ({ decorateUrl }) => {
        router.push(decorateUrl("/dashboard"));
      },
    });
    if (finError) {
      setError(friendlyClerkError(finError));
      return false;
    }
    return true;
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    const id = identifier.trim();
    const isEmail = EMAIL_RE.test(id);
    // Sign-in stays permissive (email or any existing username,
    // including ones created under older rules); the strict 3-20
    // letters/numbers rule gates signup creation only.
    const isUsername = id.length >= 2 && !/\s/.test(id);
    if (!isEmail && !isUsername) {
      setError("Enter a valid email or username.");
      return;
    }
    if (password.length < 8) {
      setError("Password needs at least 8 characters.");
      return;
    }
    setBusy(true);
    try {
      const { error: pwError } = await signIn.password({
        identifier: id,
        password,
      });
      if (pwError) {
        setError(friendlyClerkError(pwError));
        return;
      }
      if (signIn.status === "complete") {
        await finalizeAndGo();
      } else if (signIn.status === "needs_second_factor") {
        setError(
          "This account needs a second verification step. Use Google or Apple, or reset your password."
        );
      } else {
        setError(
          "Sign-in needs another step that is not set up here. Try the password reset, or use Google or Apple."
        );
      }
    } catch (err) {
      setError(friendlyClerkError(err));
    } finally {
      setBusy(false);
    }
  };

  const oauth = async (strategy: OAuthStrategy) => {
    setError("");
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
      await signIn.reset();
      // A leftover incomplete sign-up attempt in this browser (e.g.
      // "pick a username" step) interferes with sign-in OAuth: Clerk
      // resolves sso() without starting the redirect. Clear it too.
      // Signup OAuth works because it resets its own resource.
      await signUp.reset();
      const { error: ssoError } = await signIn.sso({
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
      const verification = signIn.firstFactorVerification;
      const redirectURL = verification?.externalVerificationRedirectURL;
      console.error(
        `[auth] ${provider} SSO returned`,
        { status: signIn.status, verificationStatus: verification?.status, hasRedirectURL: Boolean(redirectURL) }
      );
      if (redirectURL) {
        window.location.assign(redirectURL.toString());
        return;
      }
      // Fallback: create() with the OAuth strategy directly.
      const { error: createError } = await signIn.create({
        strategy,
        redirectUrl: "/sso-callback",
        actionCompleteRedirectUrl: "/dashboard",
      });
      const retryURL =
        signIn.firstFactorVerification?.externalVerificationRedirectURL;
      console.error(`[auth] ${provider} create fallback`, {
        status: signIn.status,
        verificationStatus: signIn.firstFactorVerification?.status,
        hasRedirectURL: Boolean(retryURL),
        createError,
      });
      if (retryURL) {
        window.location.assign(retryURL.toString());
        return;
      }
      settled = true;
      window.clearTimeout(watchdog);
      setError(
        `${provider} sign-in could not start (status: ${signIn.status}, verification: ${signIn.firstFactorVerification?.status ?? "none"}${createError ? `, code: ${(createError as { code?: string }).code ?? "unknown"}` : ""}). Try again, or use email and password.`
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

  const sendResetCode = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setResetNote("");
    const id = identifier.trim();
    if (!EMAIL_RE.test(id)) {
      setError("Password reset needs an email address, not a username.");
      return;
    }
    setBusy(true);
    try {
      const { error: createError } = await signIn.create({ identifier: id });
      if (createError) {
        setError(friendlyClerkError(createError));
        return;
      }
      const { error: sendError } =
        await signIn.resetPasswordEmailCode.sendCode();
      if (sendError) {
        setError(friendlyClerkError(sendError));
        return;
      }
      setResetSent(true);
      setResetNote("Reset code sent. Check your email.");
    } catch (err) {
      setError(friendlyClerkError(err));
    } finally {
      setBusy(false);
    }
  };

  const resetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (resettingRef.current) return;
    setError("");
    setResetNote("");
    if (resetCode.trim().length < 6) {
      setError("Enter the 6-digit code from your email.");
      return;
    }
    if (!passwordValid(newPassword)) {
      setError(
        `New password needs: ${failedPasswordRules(newPassword).join(", ")}.`
      );
      return;
    }
    if (!otpAttempts.recordAttempt()) {
      // Single lockout message: inline countdown + button timer only.
      return;
    }
    resettingRef.current = true;
    setBusy(true);
    try {
      const { error: verifyError } =
        await signIn.resetPasswordEmailCode.verifyCode({
          code: resetCode.trim(),
        });
      if (verifyError) {
        if (isVerificationExhausted(verifyError) || isRateLimited(verifyError)) {
          otpAttempts.resetAttempts();
          setResetCode("");
          const { error: sendError } =
            await signIn.resetPasswordEmailCode.sendCode();
          if (sendError) {
            setError(friendlyClerkError(sendError));
          } else {
            setResetNote(
              "That code expired after too many wrong tries. New code sent."
            );
          }
          return;
        }
        setError(friendlyClerkError(verifyError));
        return;
      }
      const { error: submitError } =
        await signIn.resetPasswordEmailCode.submitPassword({
          password: newPassword,
        });
      if (submitError) {
        // A breached new password lands here: the message says so
        // plainly, the user stays on the reset step, the password field
        // is left untouched so it can be edited in place, and nothing
        // advances until submitPassword succeeds.
        setError(friendlyClerkError(submitError));
        return;
      }
      if (signIn.status === "complete") {
        otpAttempts.resetAttempts();
        await finalizeAndGo();
      } else {
        setError("That code did not work. Check your email and try again.");
      }
    } catch (err) {
      if (isVerificationExhausted(err) || isRateLimited(err)) {
        otpAttempts.resetAttempts();
        setResetCode("");
        const { error: sendError } =
          await signIn.resetPasswordEmailCode.sendCode();
        if (sendError) setError(friendlyClerkError(sendError));
        else
          setResetNote(
            "That code expired after too many wrong tries. New code sent."
          );
      } else {
        setError(friendlyClerkError(err));
      }
    } finally {
      resettingRef.current = false;
      setBusy(false);
    }
  };

  const backToSignIn = () => {
    setBusy(false);
    setResetMode(false);
    setResetSent(false);
    setResetCode("");
    setNewPassword("");
    setResetNote("");
    setError("");
  };

  if (isSignedIn) return null;

  const errorBox = error ? (
    <AuthItem>
      <p className="border border-red-500/40 bg-red-500/10 px-4 py-3 text-xs leading-relaxed text-red-300">
        {error}
      </p>
    </AuthItem>
  ) : null;

  const noteBox = resetNote ? (
    <AuthItem>
      <p className="border border-primary/40 bg-primary/10 px-4 py-3 text-xs leading-relaxed text-primary">
        {resetNote}
      </p>
    </AuthItem>
  ) : null;

  if (resetMode) {
    return (
      <>
        <form
          ref={resetFormRef}
          onSubmit={resetSent ? resetPassword : sendResetCode}
          className="flex flex-col gap-5"
        >
          <AuthItem>
            <div className="flex flex-col gap-2">
              <label htmlFor="reset-identifier" className={labelClassName}>
                Email
              </label>
              <input
                id="reset-identifier"
                type="email"
                value={identifier}
                onChange={(e) => setIdentifier(e.target.value)}
                placeholder="you@example.com"
                autoComplete="email"
                disabled={resetSent}
                className={`${inputClassName} disabled:opacity-60`}
              />
            </div>
          </AuthItem>

          {resetSent && (
            <>
              <AuthItem>
                <div className="flex flex-col items-center gap-3">
                  <span className={labelClassName}>Enter OTP</span>
                  <OtpInput
                    length={6}
                    value={resetCode}
                    onChange={setResetCode}
                    onInvalidInput={shakeResetForm}
                    disabled={busy || !isLoaded || otpAttempts.locked}
                    autoFocus
                  />
                  <p className="text-center text-[12px] text-white/40">
                    We sent a 6-digit code to {identifier.trim()}.
                  </p>
                  {otpAttempts.locked && (
                    <p className="text-center text-[12px] font-medium text-red-300" role="alert">
                      {otpAttempts.lockMessage}
                    </p>
                  )}
                </div>
              </AuthItem>
              <AuthItem>
                <div className="flex flex-col gap-2">
                  <label htmlFor="new-password" className={labelClassName}>
                    New password
                  </label>
                  <input
                    id="new-password"
                    type="password"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="At least 8 characters"
                    autoComplete="new-password"
                    className={inputClassName}
                  />
                  <PasswordStrength password={newPassword} />
                  <PasswordRules password={newPassword} />
                </div>
              </AuthItem>
            </>
          )}

          {!(resetSent && otpAttempts.locked) && errorBox}
          {noteBox}

          <AuthItem>
            <div className="mt-2">
              <button
                type="submit"
                disabled={busy || !isLoaded || (resetSent && otpAttempts.locked)}
                className="w-full rounded-md bg-[#A3FF12] py-3 text-[14px] font-medium text-[#101010] transition-all duration-200 hover:bg-[#8fe600] active:scale-[0.98] disabled:opacity-50"
              >
                {busy
                  ? "Working..."
                  : resetSent && otpAttempts.locked
                    ? `Try again after ${otpAttempts.secondsLeft}s`
                    : resetSent
                      ? "Reset password and sign in"
                      : "Send reset code"}
              </button>
            </div>
          </AuthItem>
        </form>

        <AuthItem>
          <div className="mt-10 text-center text-[14px] text-white/50">
            <button
              type="button"
              onClick={backToSignIn}
              className="font-semibold text-white underline decoration-white/60 underline-offset-4 transition-colors duration-200 hover:text-primary hover:decoration-primary"
            >
              Back to sign in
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
            <label htmlFor="identifier" className={labelClassName}>
              Email or username
            </label>
            <input
              id="identifier"
              type="text"
              value={identifier}
              onChange={(e) => setIdentifier(e.target.value)}
              placeholder="you@example.com"
              autoComplete="username"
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
                placeholder="Your password"
                autoComplete="current-password"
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
          </div>
        </AuthItem>

        <AuthItem>
          <div className="mt-1 flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <input
                id="remember"
                type="checkbox"
                checked={remember}
                onChange={(e) => toggleRemember(e.target.checked)}
                className="size-[18px] rounded accent-[#A3FF12]"
              />
              <label htmlFor="remember" className="text-[14px] text-white/60">
                Keep me signed in
              </label>
            </div>
            <button
              type="button"
              onClick={() => {
                setBusy(false);
                setError("");
                setResetNote("");
                setResetMode(true);
              }}
              className="text-[14px] font-medium text-white underline decoration-white/60 underline-offset-4 transition-colors duration-200 hover:text-primary hover:decoration-primary"
            >
              Forgot password?
            </button>
          </div>
        </AuthItem>

        {errorBox}

        <AuthItem>
          <div className="mt-2">
            <button
              type="submit"
              disabled={busy || !isLoaded}
              className="w-full rounded-md bg-[#A3FF12] py-3 text-[14px] font-medium text-[#101010] transition-all duration-200 hover:bg-[#8fe600] active:scale-[0.98] disabled:opacity-50"
            >
              {busy ? "Signing in..." : "Sign in"}
            </button>
          </div>
        </AuthItem>
      </form>

      <AuthItem>
        <div className="mt-4 flex flex-col gap-3">
          <GoogleButton
            label="Sign in with Google"
            disabled={busy || !isLoaded}
            onClick={() => oauth("oauth_google")}
          />
          <AppleButton
            label="Sign in with Apple"
            disabled={busy || !isLoaded}
            onClick={() => oauth("oauth_apple")}
          />
        </div>
      </AuthItem>

      <AuthItem>
        <div className="mt-10 text-center text-[14px] text-white/50">
          Haven&apos;t joined yet?{" "}
          <Link
            href="/signup"
            className="font-semibold text-white underline decoration-white/60 underline-offset-4 transition-colors duration-200 hover:text-primary hover:decoration-primary"
          >
            Sign up
          </Link>
        </div>
      </AuthItem>
    </>
  );
}

/** Shown when the Clerk keys are missing: honest, no fake sign-in. */
function NotConfigured() {
  return (
    <AuthItem>
      <p className="border border-primary/40 bg-primary/10 px-4 py-3 text-xs leading-relaxed text-primary">
        Sign-in is not connected yet. The Clerk keys are missing, so this
        form cannot sign you in. Add the keys and reload the page.
      </p>
    </AuthItem>
  );
}

function LoginPageContent() {
  const configured = isClerkConfigured;
  // The proxy adds ?signin=required when it sends a signed-out visitor
  // here from a protected page. On a direct visit there is no flag, so
  // the notice stays hidden and the page just says sign in.
  const searchParams = useSearchParams();
  const redirected = searchParams.get("signin") === "required";
  const title = (
    <>
      Welcome
      <br />
      back
    </>
  );
  const sub = configured
    ? redirected
      ? "You need to be signed in to access your dashboard."
      : "Sign in to your account."
    : "Sign-in is not connected yet.";

  return (
    <AuthShell title={title} sub={sub}>
      {configured ? <LoginForm /> : <NotConfigured />}
    </AuthShell>
  );
}

export default function LoginPage() {
  const title = (
    <>
      Welcome
      <br />
      back
    </>
  );
  // useSearchParams needs a Suspense boundary; the fallback shows the
  // shell with the plain sign-in line until the param is read.
  return (
    <Suspense
      fallback={
        <AuthShell title={title} sub="Sign in to your account.">
          {null}
        </AuthShell>
      }
    >
      <LoginPageContent />
    </Suspense>
  );
}
