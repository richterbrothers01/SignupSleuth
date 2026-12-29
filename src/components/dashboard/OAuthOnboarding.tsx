"use client";

/**
 * New Google/Apple account slide blocks on the dashboard (30 Dec 2026).
 *
 * The account already exists and the user is already on the dashboard
 * (see the auto-finish in /signup). Block 1 slides in: set your
 * username. Continue slides it out and block 2 slides in: set your
 * password, with Continue / Set up later below, the generic password
 * rules, confirm password, and an "I am not a robot" block. Continue
 * unlocks only when all three are perfect: rules pass, confirm
 * matches, robot box checked.
 *
 * Reaction time: every tap reacts instantly. Continue slides to the
 * next block / closes the overlay immediately (optimistic); the Clerk
 * update runs async behind it. If the server rejects it, the block
 * slides back with the error instead of silently losing the change.
 */

import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { useUser } from "@clerk/nextjs";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { HugeiconsIcon } from "@hugeicons/react";
import { ViewIcon, ViewOffIcon } from "@hugeicons/core-free-icons";
import UsernameField from "@/components/auth/username-field";
import PasswordRules, {
  passwordValid,
} from "@/components/auth/password-rules";
import PasswordStrength from "@/components/auth/password-strength";
import { inputClassName, labelClassName } from "@/components/auth/auth-shell";
import { usernameError } from "@/lib/username";
import { friendlyClerkError } from "@/lib/clerk";
import {
  OAUTH_ONBOARDING_PENDING_KEY,
  OAUTH_ONBOARDING_STAGE_KEY,
  oauthOnboardingDoneKey,
  passwordSlideReady,
  shouldShowOAuthOnboarding,
} from "@/lib/oauth-onboarding";

type Stage = "username" | "password" | "done";

function readFlag(key: string): boolean {
  try {
    return window.localStorage.getItem(key) !== null;
  } catch {
    return false;
  }
}

export default function OAuthOnboarding() {
  const pathname = usePathname();
  const { user, isLoaded } = useUser();
  const reduceMotion = useReducedMotion();

  const [stage, setStage] = useState<Stage>("done");
  const [username, setUsername] = useState("");
  const [usernameAvailable, setUsernameAvailable] = useState<boolean | null>(
    null
  );
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [notRobot, setNotRobot] = useState(false);
  const [error, setError] = useState("");
  const decidedFor = useRef<string | null>(null);

  // Decide once per signed-in user, on the dashboard only.
  useEffect(() => {
    if (!isLoaded || !user || pathname !== "/dashboard") return;
    if (decidedFor.current === user.id) return;
    decidedFor.current = user.id;

    const show = shouldShowOAuthOnboarding({
      hasExternalAccount: user.externalAccounts.length > 0,
      passwordEnabled: user.passwordEnabled,
      createdAtMs: user.createdAt ? user.createdAt.getTime() : null,
      nowMs: Date.now(),
      pendingFlag: readFlag(OAUTH_ONBOARDING_PENDING_KEY),
      doneFlag: readFlag(oauthOnboardingDoneKey(user.id)),
    });
    if (!show) return;

    setUsername(user.username ?? "");
    let savedStage: string | null = null;
    try {
      savedStage = window.localStorage.getItem(OAUTH_ONBOARDING_STAGE_KEY);
    } catch {
      savedStage = null;
    }
    setStage(savedStage === "password" ? "password" : "username");
  }, [isLoaded, user, pathname]);

  if (!isLoaded || !user || pathname !== "/dashboard" || stage === "done") {
    return null;
  }

  const finish = () => {
    // Instant close; persistence is local and synchronous.
    setStage("done");
    try {
      window.localStorage.setItem(oauthOnboardingDoneKey(user.id), "1");
      window.localStorage.removeItem(OAUTH_ONBOARDING_PENDING_KEY);
      window.localStorage.removeItem(OAUTH_ONBOARDING_STAGE_KEY);
    } catch {
      // Storage unavailable: blocks may reappear next visit, harmless.
    }
  };

  const continueFromUsername = () => {
    const clean = username.trim();
    const problem = usernameError(clean);
    if (problem) {
      setError(problem);
      return;
    }
    if (clean !== user.username && usernameAvailable === false) {
      setError("That username is taken. Pick one of the suggestions, or another one.");
      return;
    }
    if (clean !== user.username && usernameAvailable === null) {
      setError("Still checking that username. Wait a second and try again.");
      return;
    }
    setError("");
    // Optimistic: slide to the password block on the tap itself.
    setStage("password");
    try {
      window.localStorage.setItem(OAUTH_ONBOARDING_STAGE_KEY, "password");
    } catch {
      // Non-fatal.
    }
    if (clean === user.username) return;
    // Server update runs behind the slide; failure slides back.
    void user
      .update({ username: clean })
      .catch((err) => {
        setStage("username");
        setError(friendlyClerkError(err));
        try {
          window.localStorage.setItem(OAUTH_ONBOARDING_STAGE_KEY, "username");
        } catch {
          // Non-fatal.
        }
      });
  };

  const rulesValid = passwordValid(password);
  const confirmMatches = confirm.length > 0 && confirm === password;
  const ready = passwordSlideReady({
    rulesValid,
    confirmMatches,
    notRobot,
  });

  const continueFromPassword = () => {
    if (!ready) return;
    setError("");
    // Optimistic: hand the user the dashboard on the tap itself.
    finish();
    void user
      .updatePassword({ newPassword: password })
      .then(() => {
        setPassword("");
        setConfirm("");
      })
      .catch((err) => {
        // Server rejected it (e.g. breached password): slide the
        // block back with the reason, nothing silently lost.
        try {
          window.localStorage.removeItem(oauthOnboardingDoneKey(user.id));
          window.localStorage.setItem(OAUTH_ONBOARDING_PENDING_KEY, "1");
          window.localStorage.setItem(OAUTH_ONBOARDING_STAGE_KEY, "password");
        } catch {
          // Non-fatal.
        }
        setError(friendlyClerkError(err));
        setStage("password");
      });
  };

  const slideX = reduceMotion ? 0 : 56;

  return (
    <div className="fixed inset-0 z-[60] flex items-end justify-center bg-black/55 p-4 backdrop-blur-[2px] sm:items-center">
      <div className="relative w-full max-w-md overflow-hidden rounded-3xl border border-white/12 bg-[#141814] shadow-[0_24px_60px_rgba(0,0,0,0.55)]">
        <AnimatePresence mode="wait" initial={false}>
          {stage === "username" ? (
            <motion.div
              key="username"
              initial={{ opacity: 0, x: slideX }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -slideX }}
              transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
              className="p-6"
            >
              <p className="font-mono text-[10px] font-bold tracking-widest text-primary uppercase">
                Account created · Step 1 of 2
              </p>
              <h2 className="mt-2 text-xl font-bold tracking-tight text-white">
                Set your username
              </h2>
              <p className="mt-1 text-sm leading-relaxed text-white/55">
                You are already in. Pick the username you will sign in
                with — we filled one in, change it if you want.
              </p>
              <form
                className="mt-5 flex flex-col gap-4"
                onSubmit={(e) => {
                  e.preventDefault();
                  continueFromUsername();
                }}
              >
                <UsernameField
                  id="onboarding-username"
                  value={username}
                  onChange={setUsername}
                  onAvailabilityChange={setUsernameAvailable}
                  currentUsername={user.username ?? undefined}
                />
                {error && (
                  <p className="rounded-lg border border-red-500/40 bg-red-500/10 px-4 py-3 text-xs leading-relaxed text-red-300">
                    {error}
                  </p>
                )}
                <button
                  type="submit"
                  className="w-full rounded-xl bg-primary py-3.5 text-sm font-bold text-[#101010] transition-transform duration-100 hover:bg-primary/90 active:scale-[0.98]"
                >
                  Continue
                </button>
              </form>
            </motion.div>
          ) : (
            <motion.div
              key="password"
              initial={{ opacity: 0, x: slideX }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -slideX }}
              transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
              className="max-h-[88dvh] overflow-y-auto p-6"
            >
              <p className="font-mono text-[10px] font-bold tracking-widest text-primary uppercase">
                Almost done · Step 2 of 2
              </p>
              <h2 className="mt-2 text-xl font-bold tracking-tight text-white">
                Set your password
              </h2>
              <p className="mt-1 text-sm leading-relaxed text-white/55">
                So you can also sign in with email and password, not
                only Google.
              </p>
              <form
                className="mt-5 flex flex-col gap-4"
                onSubmit={(e) => {
                  e.preventDefault();
                  continueFromPassword();
                }}
              >
                <div className="flex flex-col gap-2">
                  <label htmlFor="onboarding-password" className={labelClassName}>
                    Password
                  </label>
                  <div className="relative">
                    <input
                      id="onboarding-password"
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

                <div className="flex flex-col gap-2">
                  <label htmlFor="onboarding-confirm" className={labelClassName}>
                    Confirm password
                  </label>
                  <input
                    id="onboarding-confirm"
                    type={showPassword ? "text" : "password"}
                    value={confirm}
                    onChange={(e) => setConfirm(e.target.value)}
                    placeholder="Type it again"
                    autoComplete="new-password"
                    className={inputClassName}
                  />
                  {confirm.length > 0 && (
                    <p
                      className={`text-[12px] font-medium ${
                        confirmMatches ? "text-primary" : "text-red-300"
                      }`}
                    >
                      {confirmMatches
                        ? "✓ Passwords match"
                        : "Passwords do not match yet"}
                    </p>
                  )}
                </div>

                <label
                  className={`flex cursor-pointer items-center gap-3 rounded-xl border px-4 py-3.5 transition-colors duration-150 ${
                    notRobot
                      ? "border-primary/50 bg-primary/10"
                      : "border-white/12 bg-white/[0.03] hover:border-white/25"
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={notRobot}
                    onChange={(e) => setNotRobot(e.target.checked)}
                    className="size-5 shrink-0 cursor-pointer accent-[#a3ff12]"
                  />
                  <span className="text-sm font-medium text-white">
                    I am not a robot
                  </span>
                  {notRobot && (
                    <span aria-hidden="true" className="ml-auto font-bold text-primary">
                      ✓
                    </span>
                  )}
                </label>

                {error && (
                  <p className="rounded-lg border border-red-500/40 bg-red-500/10 px-4 py-3 text-xs leading-relaxed text-red-300">
                    {error}
                  </p>
                )}

                <div className="flex flex-col gap-2.5">
                  <button
                    type="submit"
                    disabled={!ready}
                    className="w-full rounded-xl bg-primary py-3.5 text-sm font-bold text-[#101010] transition-all duration-100 hover:bg-primary/90 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-35"
                  >
                    Continue
                  </button>
                  <button
                    type="button"
                    onClick={finish}
                    className="w-full rounded-xl border border-white/12 py-3 text-sm font-semibold text-white/70 transition-all duration-100 hover:border-white/25 hover:text-white active:scale-[0.98]"
                  >
                    Set up later
                  </button>
                </div>
              </form>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}
