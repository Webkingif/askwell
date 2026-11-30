// POST /api/clerk/webhook (project.md §6.10, §8 System). Keeps
// `accounts.plan` in sync with Clerk Billing. Public in lib/auth/routes.ts:
// there's no Clerk session, the Svix signature is the auth (project.md §9).
// Clerk retries any non-2xx, so only a failed DB write answers 500.
// Never log the payload or the signing secret.
import { NextResponse, type NextRequest } from "next/server";
import { verifyWebhook } from "@clerk/nextjs/webhooks";
import { API_ERROR_STATUS, apiError } from "@askwell/shared";
import { planChangeFromEvent } from "../../../../lib/billing/plan-change";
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

  const change = planChangeFromEvent(event);
  if (!change) return NextResponse.json({ received: true });

  try {
    await syncPlan(change);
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
