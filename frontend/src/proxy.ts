import { clerkMiddleware, createRouteMatcher } from "@clerk/nextjs/server";

const isPublicRoute = createRouteMatcher([
  "/",
  "/pricing(.*)",
  "/docs(.*)",
  "/legal(.*)",
  "/guides(.*)",
  "/sign-in(.*)",
  "/sign-up(.*)",
  "/api/webhook/stripe",
  "/api/stripe/webhook",
  // These two check the sign-in themselves and answer 401, which sends the buyer to /sign-in.
  // Behind this check they would answer 404 instead.
  "/api/checkout",
  "/api/billing-portal",
]);

const proxy = clerkMiddleware(async (auth, req) => {
  if (!isPublicRoute(req)) {
    await auth.protect();
  }
});

export default proxy;
export { proxy };

export const config = {
  matcher: ["/((?!.*\\..*|_next).*)", "/", "/(api|trpc)(.*)"],
};
