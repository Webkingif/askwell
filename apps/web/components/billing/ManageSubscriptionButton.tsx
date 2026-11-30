"use client";

import { useClerk } from "@clerk/nextjs";
import { Button } from "../ui";

/**
 * Opens Clerk's account portal: the <UserProfile /> modal, whose Billing
 * section manages the subscription (project.md §6.10). Clerk's stable API;
 * its SubscriptionDetailsButton is still experimental.
 */
export function ManageSubscriptionButton() {
  const clerk = useClerk();
  return (
    <Button
      variant="secondary"
      loading={!clerk.loaded}
      onClick={() => clerk.openUserProfile()}
    >
      Manage subscription
    </Button>
  );
}
