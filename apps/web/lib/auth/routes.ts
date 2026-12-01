// Which requests need a signed-in owner (project.md §6.2, §8).
// Pure: no Clerk, no Next imports, so it can be unit tested.
import { API_ERROR_STATUS, apiError, type ApiError } from "@askwell/shared";

export const SIGN_IN_PATH = "/sign-in";
export const SIGN_UP_PATH = "/sign-up";
export const DASHBOARD_PATH = "/dashboard";

/** API routes anyone may call: the widget, Clerk's webhook, PostHog's public config. */
const PUBLIC_API_PREFIXES = ["/api/widget/"] as const;
const PUBLIC_API_PATHS = ["/api/clerk/webhook", "/api/posthog-config"] as const;

export type RouteAccess = "public" | "owner-page" | "owner-api";

/** True when `pathname` is `base` or a path below it (`/dashboard`, `/dashboard/x`, not `/dashboardx`). */
function isUnder(pathname: string, base: string): boolean {
  return pathname === base || pathname.startsWith(`${base}/`);
}

export function routeAccess(pathname: string): RouteAccess {
  if (isUnder(pathname, DASHBOARD_PATH)) return "owner-page";
  if (isUnder(pathname, "/api")) {
    const isPublic =
      PUBLIC_API_PREFIXES.some((p) => pathname.startsWith(p)) ||
      (PUBLIC_API_PATHS as readonly string[]).includes(pathname);
    return isPublic ? "public" : "owner-api";
  }
  return "public";
}

export type AuthDecision = "allow" | "redirect-to-sign-in" | "unauthorized";

/** What the proxy does with a request: let it through, send a page visitor to sign in, or 401 an API call. */
export function authDecision(
  pathname: string,
  signedIn: boolean,
): AuthDecision {
  const access = routeAccess(pathname);
  if (access === "public" || signedIn) return "allow";
  return access === "owner-api" ? "unauthorized" : "redirect-to-sign-in";
}

export const UNAUTHORIZED_STATUS = API_ERROR_STATUS.unauthorized;

export function unauthorizedBody(): ApiError {
  return apiError("unauthorized", "Sign in to continue.");
}

/** Methods that change state: a cross-site form or fetch could forge these. */
export const MUTATING_METHODS = ["POST", "PUT", "PATCH", "DELETE"] as const;

/**
 * True when a state-changing owner API call came from another site (project.md
 * §9 CORS, audit #57 F3). A second layer behind Clerk's SameSite=Lax cookie:
 * the browser sends `Origin` on every cross-origin request and on same-origin
 * POST/PUT/PATCH/DELETE, so a foreign one means another site sent it.
 *
 * - Only owner API routes: /api/widget/* is public (any origin) and the Clerk
 *   webhook is server-to-server (its signature is the auth); routeAccess()
 *   marks both public.
 * - No `Origin` header passes: server tools and scripts don't send one, and a
 *   browser always does on these methods.
 * - `Origin: null` (sandboxed frames, privacy redirects) is foreign.
 */
export function isCrossOriginOwnerMutation(request: {
  pathname: string;
  method: string;
  origin: string | null;
  ownOrigin: string;
}): boolean {
  const method = request.method.toUpperCase();
  if (!(MUTATING_METHODS as readonly string[]).includes(method)) return false;
  if (routeAccess(request.pathname) !== "owner-api") return false;
  if (request.origin === null) return false;
  return request.origin !== request.ownOrigin;
}

export const FORBIDDEN_STATUS = API_ERROR_STATUS.forbidden;

export function crossOriginBody(): ApiError {
  return apiError(
    "forbidden",
    "Cross-site requests to this endpoint are not allowed.",
  );
}
