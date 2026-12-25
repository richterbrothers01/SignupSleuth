/**
 * Username rules, shared by the signup form (client) and the
 * username-check API route (server).
 *
 * Kept in a plain module with no "use client" directive: the API route
 * cannot import these from the client field component, because a "use
 * client" module's named exports are not available on the server.
 *
 * Rules: letters, numbers and underscores only, 3 to 64 characters.
 * ASCII only — non-ASCII lookalikes (Cyrillic а, fullwidth ｘ, …) are
 * rejected outright, so a confusable twin of an existing username
 * (e.g. xforge) can never be registered or reported available.
 */

/** Full username validation. */
export const USERNAME_RE = /^[A-Za-z0-9_]{3,64}$/;

/** Matches every character that is NOT allowed in a username. */
export const USERNAME_ALLOWED_RE = /[^A-Za-z0-9_]/g;

/**
 * Canonical form for availability checks: trimmed, NFKC-normalized,
 * lowercased. Checking the canonical form means "XFORGE" and "xforge"
 * are the same question, so case variants of a taken name are never
 * reported available. Existing usernames are unaffected (they already
 * match USERNAME_RE; lowercasing only changes the lookup key).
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
