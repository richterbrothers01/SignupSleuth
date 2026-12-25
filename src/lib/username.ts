/**
 * Username rules, shared by the signup form (client) and the
 * username-check API route (server).
 *
 * Kept in a plain module with no "use client" directive: the API route
 * cannot import these from the client field component, because a "use
 * client" module's named exports are not available on the server.
 *
 * Rules (26 Dec 2026, user's spec): 3 to 20 characters, letters and
 * numbers only — no special characters at all, not even underscores.
 * Display names follow the same length/no-specials rule, with single
 * spaces allowed between words. These rules gate account CREATION
 * only; sign-in stays permissive so existing accounts and email
 * identifiers keep working.
 * ASCII only — non-ASCII lookalikes (Cyrillic а, fullwidth ｘ, …) are
 * rejected outright, so a confusable twin of an existing username
 * (e.g. xforge) can never be registered or reported available.
 */

export const USERNAME_MIN = 3;
export const USERNAME_MAX = 20;
export const NAME_MIN = 3;
export const NAME_MAX = 20;

/** Full username validation: 3-20 letters/numbers, nothing else. */
export const USERNAME_RE = /^[A-Za-z0-9]{3,20}$/;

/** Matches every character that is NOT allowed in a username. */
export const USERNAME_ALLOWED_RE = /[^A-Za-z0-9]/g;

/** Display name: letters/numbers with single spaces between words. */
export const NAME_RE = /^[A-Za-z0-9]+(?: [A-Za-z0-9]+)*$/;

/** Matches every character that is NOT allowed in a display name. */
export const NAME_ALLOWED_RE = /[^A-Za-z0-9 ]/g;

export const USERNAME_RULE_TEXT =
  "Username must be 3 to 20 characters, letters and numbers only. No spaces or special characters.";

export const NAME_RULE_TEXT =
  "Name must be 3 to 20 characters, letters and numbers only. No special characters.";

/**
 * Canonical form for availability checks: trimmed, NFKC-normalized,
 * lowercased. Checking the canonical form means "XFORGE" and "xforge"
 * are the same question, so case variants of a taken name are never
 * reported available. Existing usernames are unaffected (they already
 * lowercasing only changes the lookup key).
 */
export function normalizeUsername(raw: string): string {
  return raw.trim().normalize("NFKC").toLowerCase();
}

/**
 * Server-side validation for the username-check route. Rejects any
 * non-ASCII input before normalization (confusables must not sneak
 * through NFKC folding into an ASCII name), then validates the
 * normalized form. Returns the normalized username, or null if invalid.
 */
export function validatedUsername(raw: string): string | null {
  const trimmed = raw.trim();
  // eslint-disable-next-line no-control-regex
  if (/[^\x00-\x7F]/.test(trimmed)) return null;
  const normalized = normalizeUsername(trimmed);
  return USERNAME_RE.test(normalized) ? normalized : null;
}

/** Client-side username error message, or null when valid. */
export function usernameError(raw: string): string | null {
  const value = raw.trim();
  if (value.length < USERNAME_MIN)
    return `Username needs at least ${USERNAME_MIN} characters.`;
  if (value.length > USERNAME_MAX)
    return `Username can be at most ${USERNAME_MAX} characters.`;
  if (!USERNAME_RE.test(value)) return USERNAME_RULE_TEXT;
  return null;
}

/** Canonical display name: trimmed, internal whitespace collapsed. */
export function normalizeName(raw: string): string {
  return raw.trim().replace(/\s+/g, " ");
}

/** Display-name error message, or null when valid. */
export function nameError(raw: string): string | null {
  const value = normalizeName(raw);
  if (value.length < NAME_MIN)
    return `Name needs at least ${NAME_MIN} characters.`;
  if (value.length > NAME_MAX)
    return `Name can be at most ${NAME_MAX} characters.`;
  if (!NAME_RE.test(value)) return NAME_RULE_TEXT;
  return null;
}

/** True when the display name passes every rule. */
export function isValidName(raw: string): boolean {
  return nameError(raw) === null;
}
