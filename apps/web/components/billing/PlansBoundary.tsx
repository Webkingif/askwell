"use client";

import { Component, type ReactNode } from "react";
import { ErrorState } from "../ui";

interface State {
  failed: boolean;
}

/**
 * Keeps a Clerk Billing failure inside the upgrade panel. Clerk's
 * <PricingTable /> throws when Billing isn't available (e.g. not enabled for
 * the instance); the owner should still see their plan, not a broken page.
 */
export class PlansBoundary extends Component<{ children: ReactNode }, State> {
  state: State = { failed: false };

  static getDerivedStateFromError(): State {
    return { failed: true };
  }

  componentDidCatch(error: unknown) {
    console.error(error);
  }

  render() {
    if (this.state.failed) {
      return (
        <ErrorState
          title="Plans aren't available right now"
          message="Try again later. Your current plan isn't affected."
        />
      );
    }
    return this.props.children;
  }
}
