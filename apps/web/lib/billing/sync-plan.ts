import "server-only";
import { track } from "../analytics/events";
import { createServiceClient } from "../supabase/service";
import type { PlanChange } from "./plan-change";

/** The `accounts` write failed. The webhook answers 500 so Clerk retries. */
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
 * Writes a plan change from a verified Clerk Billing webhook to `accounts`
 * with the service client (project.md §7: the webhook is a service_role
 * writer). Sends `upgraded` on a Free → Pro change only. Throws
 * PlanSyncError when the database write fails.
 */
export async function syncPlan(change: PlanChange): Promise<void> {
  if (change.plan === "pro") {
    if (await setPro(change.userId)) {
      track("upgraded", change.userId, { plan: "pro" });
    }
    return;
  }
  await setFree(change.userId);
}
