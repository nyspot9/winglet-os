import { getAuthServer } from "@/lib/auth/server";
const auth = getAuthServer();
if (!auth) throw new Error("WINGLET Neon Auth is not configured");
export default auth.middleware({
  loginUrl: "/sign-in",
  // Scheduled routes perform independent CRON_SECRET authentication.
  publicRoutes: ["/sign-in", "/api/health", "/api/knowledge/sync", "/api/knowledge/discover", "/api/training/index-jobs", "/api/flights/sync-cron"],
});
export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
