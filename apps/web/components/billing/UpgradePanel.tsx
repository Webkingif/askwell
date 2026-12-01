"use client";

import {
  ClerkFailed,
  ClerkLoaded,
  ClerkLoading,
  PricingTable,
} from "@clerk/nextjs";
import { ErrorState, GlassPanel, LoadingState } from "../ui";
import { CHECKOUT_COMPLETE_URL, PRO_PLAN_SLUG } from "./checkout";
import { PlansBoundary } from "./PlansBoundary";

/**
 * Clerk's pricing table for a Free owner (project.md §6.10): user billing,
 * Clerk's payment gateway. After checkout, Clerk's "Continue" button returns
 * here with the checkout flag, and the page waits for the webhook.
 */
export function UpgradePanel() {
  return (
    <GlassPanel as="section" padding="lg" aria-labelledby="upgrade">
      <h2 id="upgrade" className="text-xl font-semibold">
        Upgrade to Pro
      </h2>
      <p className="mt-1 text-sm text-muted">
        More projects, more messages and a widget that matches your brand.
      </p>
      <div className="mt-6">
        <ClerkLoading>
          <LoadingState title="Loading plans" />
        </ClerkLoading>
        <ClerkLoaded>
          <PlansBoundary>
            <PricingTable
              for="user"
              highlightedPlan={PRO_PLAN_SLUG}
              newSubscriptionRedirectUrl={CHECKOUT_COMPLETE_URL}
            />
          </PlansBoundary>
        </ClerkLoaded>
        <ClerkFailed>
          <ErrorState
            title="We couldn't load the plans"
            message="Reload the page to try again."
          />
        </ClerkFailed>
      </div>
    </GlassPanel>
  );
}
