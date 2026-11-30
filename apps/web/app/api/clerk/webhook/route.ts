// POST /api/clerk/webhook (project.md §6.10, §8 System). Keeps
// `accounts.plan` in sync with Clerk Billing. Public in lib/auth/routes.ts:
// there's no Clerk session, the Svix signature is the auth (project.md §9).
// Clerk retries any non-2xx, so only a failed Clerk read or DB write
// answers 500. The plan comes from Clerk's current subscription, never the
// event's direction (events can arrive late or out of order).
// Never log the payload or the signing secret.
import { NextResponse, type NextRequest } from "next/server";
import { verifyWebhook } from "@clerk/nextjs/webhooks";
import { API_ERROR_STATUS, apiError } from "@askwell/shared";
import { userToSync } from "../../../../lib/billing/plan-change";
import { syncPlan } from "../../../../lib/billing/sync-plan";

export async function POST(request: NextRequest) {
  // Verify first: nothing is parsed or written before this passes.
  let event: Awaited<ReturnType<typeof verifyWebhook>>;
  try {
    event = await verifyWebhook(request);
  } catch {
    return NextResponse.json(
      apiError("invalid_request", "Webhook signature verification failed."),
      { status: API_ERROR_STATUS.invalid_request },
    );
  }

  const userId = userToSync(event);
  if (!userId) return NextResponse.json({ received: true });

  try {
    await syncPlan(userId);
  } catch (error) {
    // The error carries only the step and the database error code.
    console.error(error instanceof Error ? error.message : "syncPlan failed");
    return NextResponse.json(
      apiError("internal_error", "Could not update the plan."),
      { status: API_ERROR_STATUS.internal_error },
    );
  }
  return NextResponse.json({ received: true });
}
