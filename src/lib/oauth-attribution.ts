/**
 * OAuth signup attribution decision (27 Dec 2026).
 *
 * Google/Apple sign-up leaves the site and returns straight to the
 * dashboard, so the signup-page report never fires. The dashboard
 * reports instead — but ONLY when the account was just created.
 * A returning user who clicked a short link and then signed in with
 * Google (including on the sign-in page) must never be counted as a
 * signup. Clerk's user.createdAt is the ground truth: a brand-new
 * account lands on the dashboard seconds after creation, so a tight
 * 5-minute window separates "just created" from "returning" while
 * still covering a slow OAuth round-trip. The one false-positive
 * left: an account created elsewhere minutes ago, then a short-link
 * click + sign-in inside the same 5 minutes. Accepted and bounded.
 */
export const NEW_ACCOUNT_WINDOW_MS = 5 * 60 * 1000;

export type OAuthAttributionDecision =
  | "report" // brand-new account + stored code: count it
  | "clear" // returning account (or already reported): drop the code
  | "ignore"; // no code stored: nothing to do

export function oauthAttributionDecision(input: {
  code: string | null;
  userId: string | null;
  /** Clerk user.createdAt (Date or epoch ms), null if unknown. */
  createdAt: Date | number | null;
  /** User id this browser already reported a signup for, if any. */
  reportedForUserId: string | null;
  now?: number;
}): OAuthAttributionDecision {
  if (!input.code) return "ignore";
  if (!input.userId || input.createdAt === null) return "ignore";
  if (input.reportedForUserId === input.userId) return "clear";
  const createdMs =
    input.createdAt instanceof Date
      ? input.createdAt.getTime()
      : input.createdAt;
  if (!Number.isFinite(createdMs)) return "ignore";
  const age = (input.now ?? Date.now()) - createdMs;
  // Small clock skew tolerance; older than the window = returning.
  if (age >= -60_000 && age <= NEW_ACCOUNT_WINDOW_MS) return "report";
  return "clear";
}
