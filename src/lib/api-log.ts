/**
 * Structured server-side logging + generic API error responses.
 *
 * Every API route answers failures with a fixed, generic message. Raw
 * error text (database errors, Clerk errors, stack details) never goes
 * to the client: it can leak table names, connection details, or which
 * internal check failed. The real error is logged server-side as one
 * JSON line — { level, route, message, ts } — so log search stays easy
 * on both Cloudflare Workers and Vercel.
 */


export function logStructured(
  level: "error" | "warn",
  route: string,
  message: string
): void {
  const line = JSON.stringify({
    level,
    route,
    message,
    ts: new Date().toISOString(),
  });
  if (level === "error") console.error(line);
  else console.warn(line);
}

export function logApiError(route: string, err: unknown): void {
  logStructured(
    "error",
    route,
    err instanceof Error ? err.message : "Unknown error"
  );
}

/**
 * Log the real error, answer with the generic public message only.
 * Status defaults to 500; pass another status only where the route
 * already answered with one.
 */
export function apiError(
  route: string,
  err: unknown,
  publicMessage: string,
  status = 500
): Response {
  logApiError(route, err);
  return Response.json({ error: publicMessage }, { status });
}
