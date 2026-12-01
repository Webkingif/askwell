import type { Metadata } from "next";
import { Suspense } from "react";
import { connection } from "next/server";
import {
  CHECKOUT_PARAM,
  CurrentPlan,
  ManageSubscriptionButton,
  UpgradePanel,
  UpgradePending,
  isCheckoutComplete,
} from "../../../components/billing";
import { BILLING_PATH, PageHeader } from "../../../components/dashboard";
import { ErrorState, GlassPanel, LoadingState } from "../../../components/ui";
import { ensureAccount } from "../../../lib/accounts";

export const metadata: Metadata = { title: "Billing" };

/**
 * The plan is read on the server from `accounts.plan` (project.md §9 Plan
 * bypass). The webhook (A1) keeps it in sync with Clerk Billing; nothing on
 * the client decides it.
 */
async function Billing({
  searchParams,
}: {
  searchParams: PageProps<"/dashboard/billing">["searchParams"];
}) {
  // Owner data belongs to a real request, never a prerender.
  await connection();
  let plan;
  try {
    plan = (await ensureAccount()).plan;
  } catch (error) {
    console.error(error);
    return (
      <GlassPanel padding="lg">
        <ErrorState
          title="We couldn't load your plan"
          message="Something went wrong on our side. Try again in a moment."
          action={
            <a
              href={BILLING_PATH}
              className="focus-ring glass inline-flex h-10 items-center rounded-md px-4 text-sm font-medium text-fg hover:bg-subtle"
            >
              Try again
            </a>
          }
        />
      </GlassPanel>
    );
  }

  if (plan === "pro") {
    return <CurrentPlan plan="pro" action={<ManageSubscriptionButton />} />;
  }

  const checkoutComplete = isCheckoutComplete(
    (await searchParams)[CHECKOUT_PARAM],
  );
  return (
    <>
      {checkoutComplete && <UpgradePending />}
      <CurrentPlan plan="free" />
      {!checkoutComplete && <UpgradePanel />}
    </>
  );
}

export default function BillingPage(props: PageProps<"/dashboard/billing">) {
  return (
    <>
      <PageHeader title="Billing" description="Your plan and subscription." />
      <Suspense
        fallback={
          <GlassPanel padding="lg">
            <LoadingState title="Loading your plan" />
          </GlassPanel>
        }
      >
        <Billing searchParams={props.searchParams} />
      </Suspense>
    </>
  );
}
