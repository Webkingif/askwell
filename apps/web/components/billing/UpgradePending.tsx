"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { GlassPanel, Spinner } from "../ui";
import { MAX_REFRESHES, REFRESH_INTERVAL_MS } from "./checkout";

/**
 * Shown after checkout while the plan still reads Free: the webhook (A1)
 * may land a few seconds after Clerk's checkout. Re-reads the page data on
 * the server until the plan changes; the server decides what the owner sees.
 */
export function UpgradePending() {
  const router = useRouter();
  const [refreshes, setRefreshes] = useState(0);
  const waiting = refreshes < MAX_REFRESHES;

  useEffect(() => {
    if (!waiting) return;
    const timer = setTimeout(() => {
      router.refresh();
      setRefreshes((n) => n + 1);
    }, REFRESH_INTERVAL_MS);
    return () => clearTimeout(timer);
  }, [router, waiting, refreshes]);

  return (
    <GlassPanel
      padding="md"
      role="status"
      aria-live="polite"
      className="flex items-start gap-3"
    >
      {waiting && <Spinner size="sm" label={null} />}
      <div className="min-w-0 text-sm">
        <p className="font-medium">Your upgrade is being applied</p>
        <p className="mt-0.5 text-muted">
          {waiting
            ? "Your payment went through. Pro turns on here in a few seconds."
            : "This is taking longer than usual. Reload the page in a minute."}
        </p>
      </div>
    </GlassPanel>
  );
}
