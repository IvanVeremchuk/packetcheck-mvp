import { clerkMiddleware, createRouteMatcher } from "@clerk/nextjs/server";

// Only the app needs a sign-in. Everything else is open, so a new page is never locked by accident and
// a mistyped address shows the 404 page. API routes check the sign-in themselves and answer 401.
const isPrivateRoute = createRouteMatcher(["/app", "/app/(.*)"]);

const proxy = clerkMiddleware(async (auth, req) => {
  if (isPrivateRoute(req)) {
    await auth.protect();
  }
});

export default proxy;
export { proxy };

export const config = {
  matcher: ["/((?!.*\\..*|_next).*)", "/", "/(api|trpc)(.*)"],
};
