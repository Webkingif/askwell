import { describe, expect, it } from "vitest";
import {
  PRO_PLAN_SLUG,
  planChangeFromEvent,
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

describe("planChangeFromEvent", () => {
  it("sets Pro when the Pro item becomes active", () => {
    expect(planChangeFromEvent(itemEvent("subscriptionItem.active"))).toEqual({
      userId: "user_123",
      plan: "pro",
    });
  });

  it("sets Free when the Pro item ends", () => {
    expect(planChangeFromEvent(itemEvent("subscriptionItem.ended"))).toEqual({
      userId: "user_123",
      plan: "free",
    });
  });

  it("changes nothing when the Pro item is canceled (Pro until period end)", () => {
    expect(
      planChangeFromEvent(itemEvent("subscriptionItem.canceled")),
    ).toBeNull();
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
    expect(planChangeFromEvent(itemEvent(type))).toBeNull();
  });

  it.each(["free", "free_user", "business"])(
    "ignores the %s plan's items",
    (slug) => {
      expect(
        planChangeFromEvent(itemEvent("subscriptionItem.active", { slug })),
      ).toBeNull();
      expect(
        planChangeFromEvent(itemEvent("subscriptionItem.ended", { slug })),
      ).toBeNull();
    },
  );

  it("ignores a payer with no user ID (an organization)", () => {
    expect(
      planChangeFromEvent(
        itemEvent("subscriptionItem.active", { userId: null }),
      ),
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
    expect(planChangeFromEvent(event)?.userId).toBe("user_payer");
  });

  it.each([
    null,
    "x",
    { plan: null, payer: { user_id: "u" } },
    { plan: { slug: "pro" } },
  ])("ignores a malformed payload %#", (data) => {
    expect(
      planChangeFromEvent({ type: "subscriptionItem.active", data }),
    ).toBeNull();
  });
});
