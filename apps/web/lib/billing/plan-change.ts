// Which Clerk Billing webhook events change `accounts.plan` (project.md §6.10),
// and what the plan is given the payer's current Clerk subscription.
// Pure: no Clerk, DB or Next imports, so it can be unit tested.
import type { Plan } from "@askwell/shared";

/** The Clerk Billing plan slug that maps to our `pro` plan. */
export const PRO_PLAN_SLUG = "pro";

/**
 * The parts of a verified Clerk webhook event we read. Clerk's own
 * `WebhookEvent` fits this shape; the rest of the payload is ignored.
 */
export interface BillingEventLike {
  type: string;
  data: unknown;
}

/**
 * Pro subscription-item events that trigger a plan sync. `canceled` isn't
 * one: Pro stays until the paid period ends and Clerk sends `ended`.
 */
const SYNC_EVENTS = new Set([
  "subscriptionItem.active",
  "subscriptionItem.ended",
]);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

/**
 * The payer's Clerk user ID when the event should trigger a plan sync, or
 * null when it should change nothing: an unrelated event, another plan's
 * item (including `free`), a canceled Pro item, or a payer that isn't a user
 * (an organization).
 *
 * The event only says *whom* to sync, never *which way*: Clerk can deliver
 * events late or out of order, so the plan comes from Clerk's current
 * subscription (planFromSubscription). The user ID comes only from the payer.
 */
export function userToSync(event: BillingEventLike): string | null {
  if (!SYNC_EVENTS.has(event.type)) return null;

  const { data } = event;
  if (!isRecord(data)) return null;
  if (!isRecord(data.plan) || data.plan.slug !== PRO_PLAN_SLUG) return null;
  if (!isRecord(data.payer)) return null;

  const userId = data.payer.user_id;
  if (typeof userId !== "string" || userId.length === 0) return null;
  return userId;
}

/** The parts of Clerk's `BillingSubscription` we read. */
export interface SubscriptionLike {
  subscriptionItems: readonly {
    status: string;
    plan: { slug: string } | null;
  }[];
}

/**
 * Item statuses that give the payer the plan's features. A canceled item
 * keeps them until the paid period ends, when Clerk moves it to `ended`.
 */
const ENTITLED_STATUSES = new Set(["active", "canceled"]);

/**
 * Pro when the payer's current subscription has an entitled Pro item, else
 * Free. `null` (no subscription) is Free.
 */
export function planFromSubscription(
  subscription: SubscriptionLike | null,
): Plan {
  const hasPro = subscription?.subscriptionItems.some(
    (item) =>
      item.plan?.slug === PRO_PLAN_SLUG && ENTITLED_STATUSES.has(item.status),
  );
  return hasPro ? "pro" : "free";
}
