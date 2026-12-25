import { clerkMiddleware, createRouteMatcher } from "@clerk/nextjs/server";
import {
  NextResponse,
  type NextFetchEvent,
  type NextRequest,
} from "next/server";
import { logStructured } from "@/lib/api-log";

// The app pages are protected. Everything else stays public exactly as
// the site already expects: /, /login, /signup, /r/[code], /terms,
// /privacy, and /api/* (API routes do their own auth() checks).
const isProtectedRoute = createRouteMatcher([
  "/dashboard(.*)",
  "/analytics(.*)",
  "/groups(.*)",
  "/settings(.*)",
  "/subscribe(.*)",
  "/donate(.*)",
]);

const clerk = clerkMiddleware(
  async (auth, req) => {
    const { userId } = await auth();
    // Signed-in users go straight to the app: the landing page is only for
    // visitors without an account. Two exemptions show the landing page
    // anyway: ?unknown=1 (a broken short link, so the "that link does not
    // exist" notice shows) and ?home=1 (the dashboard's Home link, which
    // takes the user back to the landing page on purpose).
    if (
      userId &&
      req.nextUrl.pathname === "/" &&
      req.nextUrl.searchParams.get("unknown") !== "1" &&
      req.nextUrl.searchParams.get("home") !== "1"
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
  },
  {
    // Only accept session tokens minted for our own origins. A token
    // whose azp (authorized party) is some other site sharing the Clerk
    // instance is rejected instead of being treated as signed in here.
    authorizedParties: [
      "https://sign.upsleuth.workers.dev",
      "https://signupsleuth.vercel.app",
      "http://localhost:3000",
    ],
  }
);

const clerkConfigured = Boolean(
  process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY &&
    process.env.CLERK_SECRET_KEY
);

export default function proxy(req: NextRequest, event: NextFetchEvent) {
  if (!clerkConfigured) {
    if (process.env.NODE_ENV === "production") {
      // Fail closed in production: with Clerk keys missing we cannot
      // tell who is signed in, so protected pages redirect to /login
      // instead of being served to everyone. Public pages (landing,
      // /r/[code], legal) still work, and API routes keep doing their
      // own auth() checks. The structured log names the real cause.
      if (isProtectedRoute(req)) {
        logStructured(
          "error",
          "proxy",
          "Clerk keys missing in production; redirecting protected route to /login"
        );
        return NextResponse.redirect(
          new URL("/login?signin=required", req.url)
        );
      }
      return NextResponse.next();
    }
    // Development only: pass through instead of crashing the whole
    // site. The auth pages then show a clear "not connected" notice
    // instead of a fake sign-in.
    return NextResponse.next();
  }
  return clerk(req, event);
}

export const config = {
  matcher: [
    // Skip Next.js internals and static files, unless found in search params
    "/((?!_next|[^?]*\\.(?:html?|css|js(?!on)|jpe?g|webp|png|gif|svg|ttf|woff2?|ico|csv|docx?|xlsx?|zip|webmanifest|txt|xml)).*)",
    // Always run for API routes
    "/(api|trpc)(.*)",
    // Clerk frontend API routes
    "/__clerk/(.*)",
  ],
};
