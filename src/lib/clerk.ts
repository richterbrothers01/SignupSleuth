/**
 * Small Clerk helpers shared by the auth pages.
 * The publishable key is public by design (it is shipped to the browser),
 * so checking for it on the client is safe.
 */

/** True when the Clerk publishable key is set, on server or client. */
export const isClerkConfigured = Boolean(
  process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY
);

const RATE_LIMIT_SIGNS = [
  "too many requests",
  "too_many_requests",
  "rate limit",
  "rate_limit",
];

const NO_PASSWORD_SIGNS = [
  "strategy_for_user_invalid",
  "verification strategy is not valid",
  "strategy is not valid for this account",
];

const EXHAUSTED_SIGNS = [
  "verification_failed",
  "verification failed",
  "too_many_attempts",
  "too many attempts",
  "verification_expired",
  "code_expired",
];

/** True when Clerk has killed this verification (too many wrong tries
 *  or expired): retrying the same code can never work, a fresh code
 *  must be prepared. */
export function isVerificationExhausted(err: unknown): boolean {
  return EXHAUSTED_SIGNS.some((sign) => clerkHaystack(err).includes(sign));
}

/** True when Clerk rate-limited the request. On an OTP verify this is
 *  how Clerk reports its per-verification attempt cap (hit after only
 *  a few wrong tries, well before our 10/min client lockout), so the
 *  verify paths treat it like an exhausted verification and auto-send
 *  a fresh code instead of showing a dead-end message. */
export function isRateLimited(err: unknown): boolean {
  return RATE_LIMIT_SIGNS.some((sign) => clerkHaystack(err).includes(sign));
}

/** Seconds until Clerk allows a retry, when the error carries it
 *  (`retryAfter` on ClerkAPIResponseError). Null when unknown. */
export function clerkRetryAfterSeconds(err: unknown): number | null {
  if (!err || typeof err !== "object") return null;
  const e = err as { retryAfter?: unknown; errors?: Array<{ meta?: { retryAfter?: unknown } }> };
  const raw = e.retryAfter ?? e.errors?.[0]?.meta?.retryAfter;
  const n = typeof raw === "number" ? raw : typeof raw === "string" ? Number(raw) : NaN;
  return Number.isFinite(n) && n > 0 ? Math.ceil(n) : null;
}

function clerkHaystack(err: unknown): string {
  let code = "";
  const parts: string[] = [];
  if (err && typeof err === "object") {
    const e = err as {
      code?: string;
      message?: string;
      longMessage?: string;
      errors?: Array<{ code?: string; message?: string; longMessage?: string }>;
    };
    if (typeof e.code === "string") code = e.code;
    if (typeof e.longMessage === "string") parts.push(e.longMessage);
    if (typeof e.message === "string") parts.push(e.message);
    if (Array.isArray(e.errors)) {
      for (const sub of e.errors) {
        if (!code && typeof sub.code === "string") code = sub.code;
        if (typeof sub.longMessage === "string") parts.push(sub.longMessage);
        if (typeof sub.message === "string") parts.push(sub.message);
      }
    }
  }
  if (err instanceof Error && err.message) parts.push(err.message);
  return `${code} ${parts.join(" ")}`.toLowerCase();
}

const BREACH_SIGNS = [
  "data breach",
  "pwned",
  "compromised",
  "form_password_pwned",
];

/**
 * One friendly message for every Clerk error, used on every error path
 * (both the `{ error }` return and the `catch` branch). Clerk's raw
 * messages leak through otherwise: a thrown rate-limit error skips the
 * mapping that only ran on the return path.
 *
 * The helper inspects `err.errors[0].code` as well as the message text,
 * because the code is what identifies a breached password
 * (`form_password_pwned`) even when the wording differs.
 *
 * - Rate limit: exact countdown when Clerk sends `retryAfter`,
 *   otherwise "try again in a minute". Pass `options.rateLimit` for a
 *   flow with its own wording.
 * - Breached password: tells the user to pick a different password.
 *   Callers keep the user on the password step and never clear the
 *   field when this fires.
 * - Everything else: the existing `clerkErrorMessage(err)` result.
 */
export function friendlyClerkError(
  err: unknown,
  options?: { rateLimit?: string }
): string {
  const haystack = clerkHaystack(err);
  if (NO_PASSWORD_SIGNS.some((sign) => haystack.includes(sign))) {
    return "This account doesn't have a password. It was created with Google or Apple, so continue with Google or Apple below.";
  }
  if (EXHAUSTED_SIGNS.some((sign) => haystack.includes(sign))) {
    return "That code can't be used anymore. Tap Resend code for a fresh one.";
  }
  if (RATE_LIMIT_SIGNS.some((sign) => haystack.includes(sign))) {
    if (options?.rateLimit) return options.rateLimit;
    const secs = clerkRetryAfterSeconds(err);
    return secs
      ? `Too many tries. Try again after ${secs} second${secs === 1 ? "" : "s"}.`
      : "Too many tries. Try again in a minute.";
  }
  if (BREACH_SIGNS.some((sign) => haystack.includes(sign))) {
    return "This password has appeared in a data breach. Pick a different password.";
  }
  return clerkErrorMessage(err);
}

/**
 * Pull the human-readable message out of a Clerk error, or fall back.
 * Clerk v7 methods return `{ error }` where error is a ClerkError (an
 * Error with a user-facing `longMessage`), so prefer that first.
 */
export function clerkErrorMessage(err: unknown): string {
  if (err && typeof err === "object") {
    const e = err as {
      longMessage?: string;
      message?: string;
      errors?: Array<{ message?: string; longMessage?: string }>;
    };
    if (typeof e.longMessage === "string" && e.longMessage) {
      return e.longMessage;
    }
    if (Array.isArray(e.errors) && e.errors.length > 0) {
      return (
        e.errors[0].longMessage ??
        e.errors[0].message ??
        "Something went wrong. Try again."
      );
    }
    if (typeof e.message === "string" && e.message) {
      return e.message;
    }
  }
  if (err instanceof Error && err.message) {
    return err.message;
  }
  return "Something went wrong. Try again.";
}

/**
 * Safe diagnostic suffix for OAuth failures: Clerk error code + message,
 * no secrets. Shown in the error box so a failed Google/Apple click
 * reveals the exact cause instead of a generic message.
 */
export function clerkErrorDiagnostic(err: unknown): string {
  if (!err || typeof err !== "object") return "";
  const e = err as {
    code?: string;
    status?: number;
    errors?: Array<{ code?: string; message?: string }>;
  };
  const code = e.code ?? e.errors?.[0]?.code ?? "";
  const status = typeof e.status === "number" ? ` http=${e.status}` : "";
  return code ? ` (code: ${code}${status})` : status ? ` (${status.trim()})` : "";
}
