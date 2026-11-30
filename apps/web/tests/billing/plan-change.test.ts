import { describe, expect, it } from "vitest";
import {
  PRO_PLAN_SLUG,
  planFromSubscription,
  userToSync,
} from "../../lib/billing/plan-change";

function itemEvent(
  type: string,
  { slug = PRO_PLAN_SLUG, userId = "user_123" as string | null } = {},
) {
  return {
    type,
    data: {
      object: "commerce_subscription_item",
      status: "active",
      plan: { slug, name: slug },
      payer: { user_id: userId, email: "a@example.com" },
    },
  };
}

describe("userToSync", () => {
  it.each(["subscriptionItem.active", "subscriptionItem.ended"])(
    "syncs the payer on the Pro item's %s",
    (type) => {
      expect(userToSync(itemEvent(type))).toBe("user_123");
    },
  );

  it("changes nothing when the Pro item is canceled (Pro until period end)", () => {
    expect(userToSync(itemEvent("subscriptionItem.canceled"))).toBeNull();
  });

  it.each([
    "subscriptionItem.updated",
    "subscriptionItem.upcoming",
    "subscriptionItem.incomplete",
    "subscriptionItem.pastDue",
    "subscription.active",
    "user.created",
    "constructor",
  ])("ignores %s", (type) => {
    expect(userToSync(itemEvent(type))).toBeNull();
  });

  it.each(["free", "free_user", "business"])(
    "ignores the %s plan's items",
    (slug) => {
      expect(
        userToSync(itemEvent("subscriptionItem.active", { slug })),
      ).toBeNull();
      expect(
        userToSync(itemEvent("subscriptionItem.ended", { slug })),
      ).toBeNull();
    },
  );

  it("ignores a payer with no user ID (an organization)", () => {
    expect(
      userToSync(itemEvent("subscriptionItem.active", { userId: null })),
    ).toBeNull();
  });

  it("takes the user ID only from the payer", () => {
    const event = {
      type: "subscriptionItem.active",
      data: {
        id: "user_attacker",
        user_id: "user_attacker",
        plan: { slug: "pro" },
        payer: { id: "cpayer_1", user_id: "user_payer" },
      },
    };
    expect(userToSync(event)).toBe("user_payer");
  });

  it.each([
    null,
    "x",
    { plan: null, payer: { user_id: "u" } },
    { plan: { slug: "pro" } },
  ])("ignores a malformed payload %#", (data) => {
    expect(userToSync({ type: "subscriptionItem.active", data })).toBeNull();
  });
});

describe("planFromSubscription", () => {
  const item = (slug: string | null, status: string) => ({
    status,
    plan: slug === null ? null : { slug },
  });
  const sub = (...items: ReturnType<typeof item>[]) => ({
    subscriptionItems: items,
  });

  it("is Pro with an active Pro item", () => {
    expect(planFromSubscription(sub(item("pro", "active")))).toBe("pro");
  });

  it("stays Pro while a canceled Pro item runs out its paid period", () => {
    expect(
      planFromSubscription(
        sub(item("pro", "canceled"), item("free", "upcoming")),
      ),
    ).toBe("pro");
  });

  it("is Pro after a re-subscribe, whatever the old item says", () => {
    expect(
      planFromSubscription(sub(item("pro", "ended"), item("pro", "active"))),
    ).toBe("pro");
  });

  it.each(["ended", "expired", "abandoned", "incomplete", "upcoming"])(
    "is Free when the Pro item is %s",
    (status) => {
      expect(
        planFromSubscription(sub(item("pro", status), item("free", "active"))),
      ).toBe("free");
    },
  );

  it("is Free on the free plan, with no plan, or with no subscription", () => {
    expect(planFromSubscription(sub(item("free", "active")))).toBe("free");
    expect(planFromSubscription(sub(item(null, "active")))).toBe("free");
    expect(planFromSubscription(sub())).toBe("free");
    expect(planFromSubscription(null)).toBe("free");
  });
});
