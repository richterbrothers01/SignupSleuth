/**
 * Username rules, shared by the signup form (client) and the
 * username-check API route (server).
 *
 * Kept in a plain module with no "use client" directive: the API route
 * cannot import these from the client field component, because a "use
 * client" module's named exports are not available on the server.
 *
 * Rules: letters, numbers and underscores only, 2 to 64 characters.
 */

/** Full username validation. */
export const USERNAME_RE = /^[A-Za-z0-9_]{2,64}$/;

/** Matches every character that is NOT allowed in a username. */
export const USERNAME_ALLOWED_RE = /[^A-Za-z0-9_]/g;
