import type { Plan } from "@askwell/shared";
import type { ReactNode } from "react";
import { Badge, GlassPanel } from "../ui";
import {
  PLAN_NAMES,
  buildPricingRows,
  splitPrice,
} from "../landing/pricing";

export interface CurrentPlanProps {
  /** Read on the server (ensureAccount), never from the client. */
  plan: Plan;
  /** Shown under the plan, e.g. the Manage subscription button. */
  action?: ReactNode;
}

/** The owner's plan, its price and what it includes (project.md §5). */
export function CurrentPlan({ plan, action }: CurrentPlanProps) {
  const { amount, per } = splitPrice(plan);
  const rows = buildPricingRows();
  return (
    <GlassPanel as="section" padding="lg" aria-labelledby="current-plan">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <p className="text-sm text-muted">Current plan</p>
          <div className="mt-1 flex items-center gap-2">
            <h2 id="current-plan" className="text-xl font-semibold">
              {PLAN_NAMES[plan]}
            </h2>
            <Badge variant={plan === "pro" ? "solid" : "outline"}>Active</Badge>
          </div>
          <p className="mt-2">
            <span className="text-3xl font-semibold tracking-tight">
              {amount}
            </span>
            <span className="text-sm text-muted">{per}</span>
          </p>
        </div>
        {action}
      </div>
      <dl className="mt-6 grid gap-x-8 gap-y-2 text-sm sm:grid-cols-2">
        {rows.map((row) => (
          <div
            key={row.label}
            className="flex justify-between gap-4 border-b border-line py-2"
          >
            <dt className="text-muted">{row.label}</dt>
            <dd className="text-right font-medium">{row.values[plan]}</dd>
          </div>
        ))}
      </dl>
    </GlassPanel>
  );
}
