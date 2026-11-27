/**
 * Small Clerk helpers shared by the auth pages.
 * The publishable key is public by design (it is shipped to the browser),
 * so checking for it on the client is safe.
 */

/** True when the Clerk publishable key is set, on server or client. */
export const isClerkConfigured = Boolean(
  process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY
);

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
