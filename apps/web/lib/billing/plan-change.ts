// Which Clerk Billing webhook events change `accounts.plan` (project.md §6.10).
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

export interface PlanChange {
  /** The payer's Clerk user ID. */
  userId: string;
  plan: Plan;
}

/** What each Pro subscription-item event does to the plan. */
const PRO_ITEM_EVENTS = new Map<string, Plan | null>([
  // Paid checkout succeeded (or a free trial started).
  ["subscriptionItem.active", "pro"],
  // The paid period is over. Clerk sends this after a cancellation too.
  ["subscriptionItem.ended", "free"],
  // Canceled: Pro stays until the period ends and Clerk sends `ended`.
  ["subscriptionItem.canceled", null],
]);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

/**
 * The plan change an event asks for, or null when it asks for none:
 * an unrelated event, another plan's item (including `free`), a canceled
 * Pro item, or a payer that isn't a user (an organization).
 *
 * The user ID comes only from the event's payer.
 */
export function planChangeFromEvent(
  event: BillingEventLike,
): PlanChange | null {
  const plan = PRO_ITEM_EVENTS.get(event.type);
  if (!plan) return null;

  const { data } = event;
  if (!isRecord(data)) return null;
  if (!isRecord(data.plan) || data.plan.slug !== PRO_PLAN_SLUG) return null;
  if (!isRecord(data.payer)) return null;

  const userId = data.payer.user_id;
  if (typeof userId !== "string" || userId.length === 0) return null;
  return { userId, plan };
}
