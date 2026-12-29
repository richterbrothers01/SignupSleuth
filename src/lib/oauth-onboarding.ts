/**
 * Google/Apple new-account onboarding decisions (30 Dec 2026).
 *
 * Flow: Continue with Google anywhere -> account is created and the
 * user lands on the dashboard directly. Clerk still requires a
 * username before the sign-up can complete, so /signup auto-fills a
 * generated one to finish instantly; the dashboard then slides in a
 * "set your username" block, then a "set your password" block
 * (Continue / Set up later). This module holds the pure pieces:
 * generated username candidates and whether the blocks should show.
 */

export const OAUTH_ONBOARDING_PENDING_KEY = "ss_oauth_onboarding_pending";
export const OAUTH_ONBOARDING_STAGE_KEY = "ss_oauth_onboarding_stage";
export const oauthOnboardingDoneKey = (userId: string) =>
  `ss_oauth_onboarding_done:${userId}`;

/** How long after account creation the dashboard blocks may appear
 *  even without the pending flag (login-page Google sign-ups). */
export const OAUTH_ONBOARDING_WINDOW_MS = 15 * 60_000;

/**
 * A valid generated username (3-20 letters/numbers) from an email or
 * name, plus a numeric suffix so collisions are unlikely. `salt`
 * varies per retry when Clerk reports the candidate taken.
 */
export function generatedUsername(
  source: string | null | undefined,
  salt: number
): string {
  const base = (source ?? "")
    .split("@")[0]
    .replace(/[^A-Za-z0-9]/g, "")
    .slice(0, 12);
  const stem = base.length >= 3 ? base : `creator${base}`;
  const suffix = String(1000 + (Math.abs(salt) % 9000));
  return `${stem}${suffix}`.slice(0, 20);
}

export interface OnboardingDecisionInput {
  /** Has a Google/Apple (external) account attached. */
  hasExternalAccount: boolean;
  /** Already has a password set. */
  passwordEnabled: boolean;
  /** Account creation time (ms epoch), if known. */
  createdAtMs: number | null;
  nowMs: number;
  /** Pending flag set by the OAuth finish step in this browser. */
  pendingFlag: boolean;
  /** User already finished or chose "set up later" on this device. */
  doneFlag: boolean;
}

/**
 * Show the username/password slide blocks only for brand-new OAuth
 * accounts that have no password yet and have not dismissed them.
 * Returning users and email/password accounts never see them.
 */
export function shouldShowOAuthOnboarding(
  input: OnboardingDecisionInput
): boolean {
  if (input.doneFlag) return false;
  if (!input.hasExternalAccount) return false;
  if (input.passwordEnabled) return false;
  if (input.pendingFlag) return true;
  if (input.createdAtMs === null) return false;
  return input.nowMs - input.createdAtMs <= OAUTH_ONBOARDING_WINDOW_MS;
}

/** The three password-slide checks that must all be perfect. */
export function passwordSlideReady(input: {
  rulesValid: boolean;
  confirmMatches: boolean;
  notRobot: boolean;
}): boolean {
  return input.rulesValid && input.confirmMatches && input.notRobot;
}
