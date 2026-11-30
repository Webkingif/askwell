import { BILLING_PATH } from "../dashboard/nav";

/** The Clerk Billing plan slug for Pro (the webhook, lib/billing, uses the same). */
export const PRO_PLAN_SLUG = "pro";

/** Search param Clerk's checkout "Continue" button brings back. */
export const CHECKOUT_PARAM = "checkout";
export const CHECKOUT_COMPLETE = "complete";
export const CHECKOUT_COMPLETE_URL = `${BILLING_PATH}?${CHECKOUT_PARAM}=${CHECKOUT_COMPLETE}`;

/** How often, and how many times, to re-read the plan while the webhook lands. */
export const REFRESH_INTERVAL_MS = 3000;
export const MAX_REFRESHES = 20;

/** True when the URL says the owner just finished Clerk's checkout. */
export function isCheckoutComplete(
  value: string | string[] | undefined,
): boolean {
  return value === CHECKOUT_COMPLETE;
}
