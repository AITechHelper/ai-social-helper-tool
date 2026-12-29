import { clerkMiddleware, createRouteMatcher } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

// Public routes that don't require auth
const isPublicRoute = createRouteMatcher([
  "/get-started(.*)",
  "/sign-in(.*)",
  "/sign-up(.*)",
  "/sso-callback(.*)",
  "/subscribe",
  "/privacy",
  "/terms",
  "/api/stripe/webhook",
  "/api/instagram/callback",
  "/api/facebook/callback",
  "/api/auth/apple-native",
  "/api/cron(.*)", // checks its own secret
]);

// Niche-specific calendar URL → template key mapping
const NICHE_CALENDAR_MAP: Record<string, string> = {
  "/realtor-calendar": "realtor",
  "/fitness-coach-calendar": "fitness",
  "/restaurant-calendar": "restaurant",
};

export default clerkMiddleware(async (auth, req: NextRequest) => {
  // Development-only auth bypass - NEVER bypasses in production
  if (
    process.env.NODE_ENV === "development" &&
    process.env.DEV_BYPASS_AUTH === "true"
  ) {
    return NextResponse.next();
  }

  const { userId } = await auth();
  const { pathname } = req.nextUrl;

  // Handle root route: unauthenticated → /get-started, authenticated → serve dashboard at /
  if (pathname === "/") {
    if (!userId) {
      return NextResponse.redirect(new URL("/get-started", req.url));
    }
    // Rewrite internally to /dashboard — URL stays as aisocialhelper.com
    return NextResponse.rewrite(new URL("/dashboard", req.url));
  }

  // Allow public routes
  if (isPublicRoute(req)) {
    return NextResponse.next();
  }

  // If not logged in, redirect to sign-in
  if (!userId) {
    const signInUrl = new URL("/sign-in", req.url);
    signInUrl.searchParams.set("redirect_url", pathname);
    return NextResponse.redirect(signInUrl);
  }

  // Rewrite niche-specific calendar URLs → /calendar?niche=KEY (URL stays clean)
  if (NICHE_CALENDAR_MAP[pathname]) {
    const nicheKey = NICHE_CALENDAR_MAP[pathname];
    return NextResponse.rewrite(new URL(`/calendar?niche=${nicheKey}`, req.url));
  }

  return NextResponse.next();
});

export const config = {
  matcher: [
    // Skip Next.js internals and static files
    "/((?!_next|[^?]*\\.(?:html?|css|js(?!on)|jpe?g|webp|png|gif|svg|ttf|woff2?|ico|csv|docx?|xlsx?|zip|webmanifest)).*)",
    // Always run for API routes
    "/(api|trpc)(.*)",
  ],
};
