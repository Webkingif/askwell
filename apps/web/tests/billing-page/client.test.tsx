// @vitest-environment happy-dom
import { act, cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  MAX_REFRESHES,
  REFRESH_INTERVAL_MS,
} from "../../components/billing/checkout";

const refresh = vi.hoisted(() => vi.fn());
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }));

const clerk = vi.hoisted(() => ({ loaded: true, openUserProfile: vi.fn() }));
vi.mock("@clerk/nextjs", () => ({ useClerk: () => clerk }));

const { ManageSubscriptionButton, UpgradePending } =
  await import("../../components/billing");

afterEach(cleanup);

describe("ManageSubscriptionButton", () => {
  beforeEach(() => {
    clerk.loaded = true;
    clerk.openUserProfile.mockClear();
  });

  it("opens Clerk's account portal", async () => {
    render(<ManageSubscriptionButton />);
    await userEvent.click(
      screen.getByRole("button", { name: "Manage subscription" }),
    );
    expect(clerk.openUserProfile).toHaveBeenCalledTimes(1);
  });

  it("waits for Clerk to load", () => {
    clerk.loaded = false;
    render(<ManageSubscriptionButton />);
    const button = screen.getByRole<HTMLButtonElement>("button", {
      name: "Manage subscription",
    });
    expect(button.disabled).toBe(true);
  });
});

describe("UpgradePending", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    refresh.mockClear();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("re-reads the page data from the server until it gives up", () => {
    render(<UpgradePending />);
    expect(screen.getByRole("status").textContent).toContain(
      "Your upgrade is being applied",
    );
    expect(refresh).not.toHaveBeenCalled();

    act(() => vi.advanceTimersByTime(REFRESH_INTERVAL_MS));
    expect(refresh).toHaveBeenCalledTimes(1);

    for (let i = 0; i < MAX_REFRESHES + 5; i++) {
      act(() => vi.advanceTimersByTime(REFRESH_INTERVAL_MS));
    }
    expect(refresh).toHaveBeenCalledTimes(MAX_REFRESHES);
    expect(screen.getByRole("status").textContent).toContain(
      "taking longer than usual",
    );
  });
});

describe("UpgradePanel", () => {
  it("keeps a Clerk Billing failure inside the panel", async () => {
    vi.resetModules();
    vi.doMock("@clerk/nextjs", () => ({
      ClerkLoaded: ({ children }: { children: React.ReactNode }) => children,
      ClerkLoading: () => null,
      ClerkFailed: () => null,
      PricingTable: () => {
        throw new Error("Clerk: billing is disabled");
      },
    }));
    const { UpgradePanel } = await import("../../components/billing");
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    render(<UpgradePanel />);
    expect(screen.getByRole("alert").textContent).toContain(
      "Plans aren't available right now",
    );
    expect(
      screen.getByRole("heading", { name: "Upgrade to Pro" }),
    ).toBeTruthy();
    log.mockRestore();
    vi.doUnmock("@clerk/nextjs");
  });
});
