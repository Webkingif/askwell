import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderToReadableStream } from "react-dom/server";
import { PLAN_PRICES, type Plan } from "@askwell/shared";

vi.mock("server-only", () => ({}));
vi.mock("next/server", () => ({ connection: async () => {} }));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: () => {} }),
}));

/** Clerk's components stand in as markers; the real ones need Clerk loaded. */
const pricingTableProps = vi.hoisted(() => ({ current: null as unknown }));
vi.mock("@clerk/nextjs", () => ({
  ClerkLoaded: ({ children }: { children: React.ReactNode }) => children,
  ClerkLoading: () => null,
  ClerkFailed: () => null,
  PricingTable: (props: Record<string, unknown>) => {
    pricingTableProps.current = props;
    return <div>[clerk-pricing-table]</div>;
  },
  useClerk: () => ({ loaded: true, openUserProfile: () => {} }),
}));

/** The plan comes only from the server's ensureAccount. */
const account = vi.hoisted(() => ({
  plan: "free" as Plan,
  fail: false,
  calls: 0,
}));
vi.mock("../../lib/accounts", () => ({
  ensureAccount: async () => {
    account.calls += 1;
    if (account.fail) throw new Error("ensureAccount: read failed (PGRST301)");
    return { clerk_user_id: "user_a", plan: account.plan };
  },
}));

const { default: BillingPage } = await import(
  "../../app/dashboard/billing/page"
);

async function render(search: Record<string, string> = {}): Promise<string> {
  const stream = await renderToReadableStream(
    <BillingPage
      params={Promise.resolve({})}
      searchParams={Promise.resolve(search)}
    />,
  );
  await stream.allReady;
  return (await new Response(stream).text())
    .replace(/<!-- -->/g, "")
    .replace(/<[^>]+>/g, " ")
    .replace(/&#x27;/g, "'")
    .replace(/\s+/g, " ");
}

beforeEach(() => {
  account.plan = "free";
  account.fail = false;
  account.calls = 0;
  pricingTableProps.current = null;
});

describe("Billing page", () => {
  it("shows a Free owner the Free plan and Clerk's pricing table", async () => {
    const t = await render();
    expect(t).toContain("Current plan Free");
    expect(t).toContain("$0 /month");
    expect(t).toContain("Projects 1");
    expect(t).toContain("Messages / month (per project) 100");
    expect(t).toContain("Upgrade to Pro");
    expect(t).toContain("[clerk-pricing-table]");
    expect(t).not.toContain("Manage subscription");
    expect(pricingTableProps.current).toEqual({
      for: "user",
      highlightedPlan: "pro",
      newSubscriptionRedirectUrl: "/dashboard/billing?checkout=complete",
    });
  });

  it("shows a Pro owner Pro, its price and Manage, without the pricing table", async () => {
    account.plan = "pro";
    const t = await render();
    expect(t).toContain("Current plan Pro");
    expect(PLAN_PRICES.pro.display).toBe("$19/month");
    expect(t).toContain("$19 /month");
    expect(t).toContain("Messages / month (per project) 2,000");
    expect(t).toContain("Manage subscription");
    expect(t).not.toContain("[clerk-pricing-table]");
    expect(t).not.toContain("Upgrade to Pro");
  });

  it("reads the plan from the server on every render", async () => {
    await render();
    expect(account.calls).toBe(1);
    account.plan = "pro";
    expect(await render()).toContain("Current plan Pro");
    expect(account.calls).toBe(2);
  });

  it("says the upgrade is being applied after checkout while the plan reads Free", async () => {
    const t = await render({ checkout: "complete" });
    expect(t).toContain("Your upgrade is being applied");
    expect(t).toContain("Current plan Free");
    expect(t).not.toContain("[clerk-pricing-table]");
  });

  it("ignores the checkout flag once the server reads Pro", async () => {
    account.plan = "pro";
    const t = await render({ checkout: "complete" });
    expect(t).not.toContain("Your upgrade is being applied");
    expect(t).toContain("Current plan Pro");
  });

  it("does not trust the URL: a checkout flag never shows Pro to a Free owner", async () => {
    const t = await render({ checkout: "complete", plan: "pro" });
    expect(t).not.toContain("Current plan Pro");
    expect(t).not.toContain("Manage subscription");
  });

  it("shows the error state when the plan can't be read", async () => {
    account.fail = true;
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const t = await render();
    expect(t).toContain("We couldn't load your plan");
    expect(t).not.toContain("[clerk-pricing-table]");
    log.mockRestore();
  });
});
