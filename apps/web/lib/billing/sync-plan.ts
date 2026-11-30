import "server-only";
import { clerkClient } from "@clerk/nextjs/server";
import { isClerkAPIResponseError } from "@clerk/nextjs/errors";
import { track } from "../analytics/events";
import { createServiceClient } from "../supabase/service";
import { planFromSubscription, type SubscriptionLike } from "./plan-change";

/**
 * Reading Clerk or writing `accounts` failed. The webhook answers 500 so
 * Clerk retries.
 */
export class PlanSyncError extends Error {
  constructor(step: string, code: string | undefined, cause: unknown) {
    // Never the user ID or the payload in the message (project.md §9).
    super(`syncPlan: ${step} failed (${code || "no code"})`, { cause });
    this.name = "PlanSyncError";
  }
}

type DbResult = {
  data: { clerk_user_id: string }[] | null;
  error: { code?: string } | null;
};

function rowsOrThrow(step: string, result: DbResult): number {
  if (result.error) {
    throw new PlanSyncError(step, result.error.code, result.error);
  }
  return result.data?.length ?? 0;
}

/**
 * Sets the owner to Pro. Returns true only when this call moved the row
 * from Free (or created it as Pro), so a retried event never counts twice.
 *
 * Each step is one atomic statement:
 * 1. UPDATE … SET plan = 'pro' WHERE plan <> 'pro' RETURNING: a Free row.
 * 2. INSERT … ON CONFLICT DO NOTHING RETURNING: no row yet.
 * 3. Step 1 again: ensureAccount inserted a Free row between 1 and 2.
 * Nothing written by all three means the row was already Pro.
 */
async function setPro(userId: string): Promise<boolean> {
  const accounts = () => createServiceClient().from("accounts");
  const promoteFree = async () =>
    rowsOrThrow(
      "update",
      await accounts()
        .update({ plan: "pro" })
        .eq("clerk_user_id", userId)
        .neq("plan", "pro")
        .select("clerk_user_id"),
    ) > 0;

  if (await promoteFree()) return true;
  const inserted = rowsOrThrow(
    "insert",
    await accounts()
      .upsert(
        { clerk_user_id: userId, plan: "pro" },
        { onConflict: "clerk_user_id", ignoreDuplicates: true },
      )
      .select("clerk_user_id"),
  );
  if (inserted > 0) return true;
  return promoteFree();
}

/**
 * Sets the owner back to Free. With no row there's nothing to change: a new
 * row defaults to Free, and creating it here would take `signed_up` away
 * from ensureAccount.
 */
async function setFree(userId: string): Promise<void> {
  rowsOrThrow(
    "update",
    await createServiceClient()
      .from("accounts")
      .update({ plan: "free" })
      .eq("clerk_user_id", userId)
      .select("clerk_user_id"),
  );
}

/**
 * The payer's current Clerk Billing subscription, or null when Clerk has
 * none for them (404). Any other failure throws, so Clerk retries the event.
 */
async function currentSubscription(
  userId: string,
): Promise<SubscriptionLike | null> {
  try {
    const clerk = await clerkClient();
    return await clerk.billing.getUserBillingSubscription(userId);
  } catch (error) {
    if (isClerkAPIResponseError(error) && error.status === 404) return null;
    const status = isClerkAPIResponseError(error)
      ? String(error.status)
      : undefined;
    throw new PlanSyncError("clerk read", status, error);
  }
}

/**
 * Brings `accounts.plan` in line with the payer's current Clerk Billing
 * subscription (project.md §6.10). Called for a verified Pro item event, but
 * the event's direction is never trusted: Clerk can deliver events late or
 * out of order (a stale `ended` after a newer `active`), so the plan comes
 * from Clerk's current state, read now. Writes with the service client
 * (project.md §7: the webhook is a service_role writer). Sends `upgraded` on
 * an actual Free → Pro row change only. Throws PlanSyncError when the Clerk
 * read or the database write fails.
 */
export async function syncPlan(userId: string): Promise<void> {
  const plan = planFromSubscription(await currentSubscription(userId));
  if (plan === "pro") {
    if (await setPro(userId)) {
      track("upgraded", userId, { plan: "pro" });
    }
    return;
  }
  await setFree(userId);
}
