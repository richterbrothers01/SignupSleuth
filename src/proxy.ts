import { clerkMiddleware, createRouteMatcher } from "@clerk/nextjs/server";
import {
  NextResponse,
  type NextFetchEvent,
  type NextRequest,
} from "next/server";

// Only the dashboard is protected. Everything else stays public exactly as
// the site already expects: /, /login, /signup, /r/[code], /terms,
// /privacy, and /api/*.
const isProtectedRoute = createRouteMatcher(["/dashboard(.*)"]);

const clerk = clerkMiddleware(async (auth, req) => {
  const { userId } = await auth();
  // Signed-in users go straight to the app: the landing page is only for
  // visitors without an account. The ?unknown=1 case is exempt so a
  // signed-in user who clicks a broken short link still sees the "that
  // link does not exist" notice on the landing page instead of silently
  // landing on the dashboard.
  if (
    userId &&
    req.nextUrl.pathname === "/" &&
    req.nextUrl.searchParams.get("unknown") !== "1"
  ) {
    return NextResponse.redirect(new URL("/dashboard", req.url));
  }
  if (isProtectedRoute(req)) {
    if (!userId) {
      // Send signed-out visitors to the app's own login page. Do NOT use
      // auth.protect() here: it redirects to the sign-in URL configured in
      // the Clerk dashboard (the hosted accounts.dev sign-in), which
      // bypasses our custom Auth12 /login page. The ?signin=required flag
      // marks a redirect from a protected page, so /login shows its
      // "you need to be signed in" notice only then, not on a direct visit.
      return NextResponse.redirect(new URL("/login?signin=required", req.url));
    }
  }
});

const clerkConfigured = Boolean(
  process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY &&
    process.env.CLERK_SECRET_KEY
);

// If the Clerk keys are missing, the proxy passes requests through instead
// of crashing the whole site. The auth pages then show a clear
// "not connected" notice instead of a fake sign-in.
export default function proxy(req: NextRequest, event: NextFetchEvent) {
  if (!clerkConfigured) {
    return NextResponse.next();
  }
  return clerk(req, event);
}

export const config = {
  matcher: [
    // Skip Next.js internals and static files, unless found in search params
    "/((?!_next|[^?]*\\.(?:html?|css|js(?!on)|jpe?g|webp|png|gif|svg|ttf|woff2?|ico|csv|docx?|xlsx?|zip|webmanifest)).*)",
    // Always run for API routes
    "/(api|trpc)(.*)",
    // Clerk frontend API routes
    "/__clerk/(.*)",
  ],
};
