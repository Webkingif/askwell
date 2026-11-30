import { apiErrorSchema } from "@askwell/shared";
import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

/** Stands in for Svix: a request is "signed" when it carries this header. */
const verifyWebhook = vi.hoisted(() =>
  vi.fn(async (req: Request) => {
    if (req.headers.get("svix-signature") !== "valid") {
      throw new Error("No matching signature found");
    }
    return (await req.json()) as unknown;
  }),
);
vi.mock("@clerk/nextjs/webhooks", () => ({ verifyWebhook }));

const track = vi.hoisted(() => vi.fn());
vi.mock("../../lib/analytics/events", () => ({ track }));

type Item = { status: string; plan: { slug: string } | null };

/**
 * Clerk's current Billing state per user: what
 * billing.getUserBillingSubscription returns now. `"missing"` is a 404,
 * `"down"` any other failure.
 */
const clerk = vi.hoisted(() => ({
  subs: new Map<string, Item[] | "missing" | "down">(),
  reads: 0,
}));
vi.mock("@clerk/nextjs/server", async () => {
  const { ClerkAPIResponseError } = await import("@clerk/nextjs/errors");
  return {
    clerkClient: async () => ({
      billing: {
        getUserBillingSubscription: async (userId: string) => {
          clerk.reads += 1;
          const sub = clerk.subs.get(userId) ?? "missing";
          if (sub === "missing") {
            throw new ClerkAPIResponseError("Not Found", {
              data: [],
              status: 404,
            });
          }
          if (sub === "down") {
            throw new ClerkAPIResponseError("Bad Gateway", {
              data: [],
              status: 502,
            });
          }
          return { subscriptionItems: sub };
        },
      },
    }),
  };
});

const proActive: Item[] = [{ status: "active", plan: { slug: "pro" } }];
const proCanceled: Item[] = [
  { status: "canceled", plan: { slug: "pro" } },
  { status: "upcoming", plan: { slug: "free" } },
];
const proEnded: Item[] = [
  { status: "ended", plan: { slug: "pro" } },
  { status: "active", plan: { slug: "free" } },
];

type DbError = { code: string; message: string } | null;

/** A tiny in-memory `accounts` table behind a fake service client. */
const db = vi.hoisted(() => ({
  rows: new Map<string, { clerk_user_id: string; plan: string }>(),
  writes: 0,
  error: null as DbError,
}));

vi.mock("../../lib/supabase/service", () => ({
  createServiceClient: () => ({
    from: (table: string) => {
      expect(table).toBe("accounts");
      return {
        // UPDATE accounts SET … WHERE clerk_user_id = $1 [AND plan <> $2] RETURNING
        update: (values: { plan: string }) => {
          const filters: { eq?: string; neq?: string } = {};
          const builder = {
            eq: (col: string, v: string) => {
              expect(col).toBe("clerk_user_id");
              filters.eq = v;
              return builder;
            },
            neq: (col: string, v: string) => {
              expect(col).toBe("plan");
              filters.neq = v;
              return builder;
            },
            select: async () => {
              db.writes += 1;
              if (db.error) return { data: null, error: db.error };
              const row = filters.eq ? db.rows.get(filters.eq) : undefined;
              if (!row || (filters.neq && row.plan === filters.neq)) {
                return { data: [], error: null };
              }
              row.plan = values.plan;
              return {
                data: [{ clerk_user_id: row.clerk_user_id }],
                error: null,
              };
            },
          };
          return builder;
        },
        // INSERT … ON CONFLICT DO NOTHING RETURNING
        upsert: (
          values: { clerk_user_id: string; plan: string },
          options: { onConflict: string; ignoreDuplicates: boolean },
        ) => ({
          select: async () => {
            expect(options).toEqual({
              onConflict: "clerk_user_id",
              ignoreDuplicates: true,
            });
            db.writes += 1;
            if (db.error) return { data: null, error: db.error };
            if (db.rows.has(values.clerk_user_id))
              return { data: [], error: null };
            db.rows.set(values.clerk_user_id, { ...values });
            return {
              data: [{ clerk_user_id: values.clerk_user_id }],
              error: null,
            };
          },
        }),
      };
    },
  }),
}));

const { POST } = await import("../../app/api/clerk/webhook/route");

const USER = "user_owner";

function itemEvent(type: string, slug = "pro", userId = USER) {
  return {
    type,
    object: "event",
    data: {
      id: "csi_1",
      object: "commerce_subscription_item",
      plan: { slug },
      payer: { user_id: userId },
    },
  };
}

function post(body: unknown, signature: string | null = "valid") {
  const headers = new Headers({ "content-type": "application/json" });
  if (signature) headers.set("svix-signature", signature);
  return POST(
    new NextRequest("http://localhost/api/clerk/webhook", {
      method: "POST",
      headers,
      body: JSON.stringify(body),
    }),
  );
}

const planOf = (id = USER) => db.rows.get(id)?.plan;

beforeEach(() => {
  clerk.subs.clear();
  clerk.reads = 0;
  db.rows.clear();
  db.writes = 0;
  db.error = null;
  track.mockClear();
  verifyWebhook.mockClear();
});

describe("POST /api/clerk/webhook", () => {
  it.each([null, "forged"])(
    "answers 400 with no write when the signature is %s",
    async (signature) => {
      db.rows.set(USER, { clerk_user_id: USER, plan: "free" });
      const res = await post(itemEvent("subscriptionItem.active"), signature);
      expect(res.status).toBe(400);
      const body: unknown = await res.json();
      expect(apiErrorSchema.parse(body).error.code).toBe("invalid_request");
      expect(db.writes).toBe(0);
      expect(planOf()).toBe("free");
      expect(track).not.toHaveBeenCalled();
    },
  );

  it("sets Pro on an active Pro item and sends one `upgraded`", async () => {
    clerk.subs.set(USER, proActive);
    db.rows.set(USER, { clerk_user_id: USER, plan: "free" });
    const res = await post(itemEvent("subscriptionItem.active"));
    expect(res.status).toBe(200);
    expect(planOf()).toBe("pro");
    expect(track).toHaveBeenCalledTimes(1);
    expect(track).toHaveBeenCalledWith("upgraded", USER, { plan: "pro" });
  });

  it("creates the account as Pro when the owner has no row yet", async () => {
    clerk.subs.set(USER, proActive);
    const res = await post(itemEvent("subscriptionItem.active"));
    expect(res.status).toBe(200);
    expect(planOf()).toBe("pro");
    expect(track).toHaveBeenCalledTimes(1);
  });

  it("does not send `upgraded` again for a retried active event", async () => {
    clerk.subs.set(USER, proActive);
    db.rows.set(USER, { clerk_user_id: USER, plan: "free" });
    await post(itemEvent("subscriptionItem.active"));
    const retry = await post(itemEvent("subscriptionItem.active"));
    expect(retry.status).toBe(200);
    expect(planOf()).toBe("pro");
    expect(track).toHaveBeenCalledTimes(1);
  });

  it("sets Free when the Pro item ends", async () => {
    clerk.subs.set(USER, proEnded);
    db.rows.set(USER, { clerk_user_id: USER, plan: "pro" });
    const res = await post(itemEvent("subscriptionItem.ended"));
    expect(res.status).toBe(200);
    expect(planOf()).toBe("free");
    expect(track).not.toHaveBeenCalled();
  });

  it("does not create a row when an owner with none ends Pro", async () => {
    clerk.subs.set(USER, proEnded);
    const res = await post(itemEvent("subscriptionItem.ended"));
    expect(res.status).toBe(200);
    expect(db.rows.size).toBe(0);
  });

  it("keeps Pro when the Pro item is canceled", async () => {
    db.rows.set(USER, { clerk_user_id: USER, plan: "pro" });
    const res = await post(itemEvent("subscriptionItem.canceled"));
    expect(res.status).toBe(200);
    expect(planOf()).toBe("pro");
    expect(db.writes).toBe(0);
    expect(clerk.reads).toBe(0);
  });

  it.each([
    [
      "the free plan's active item",
      itemEvent("subscriptionItem.active", "free"),
    ],
    ["the free plan's ended item", itemEvent("subscriptionItem.ended", "free")],
    ["an unrelated event", { type: "user.created", data: { id: USER } }],
    ["a subscription event", { type: "subscription.active", data: {} }],
  ])("answers 200 with no write for %s", async (_label, event) => {
    db.rows.set(USER, { clerk_user_id: USER, plan: "pro" });
    const res = await post(event);
    expect(res.status).toBe(200);
    expect(db.writes).toBe(0);
    expect(clerk.reads).toBe(0);
    expect(planOf()).toBe("pro");
    expect(track).not.toHaveBeenCalled();
  });

  it("answers 500 so Clerk retries when the DB write fails", async () => {
    clerk.subs.set(USER, proActive);
    db.rows.set(USER, { clerk_user_id: USER, plan: "free" });
    db.error = { code: "08006", message: "connection failure" };
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const res = await post(itemEvent("subscriptionItem.active"));
    expect(res.status).toBe(500);
    const body: unknown = await res.json();
    expect(apiErrorSchema.parse(body).error.code).toBe("internal_error");
    expect(track).not.toHaveBeenCalled();
    // The log line carries no user ID or payload.
    expect(JSON.stringify(log.mock.calls)).not.toContain(USER);
    log.mockRestore();
  });

  it("answers 500 when ending Pro fails to write", async () => {
    clerk.subs.set(USER, proEnded);
    db.rows.set(USER, { clerk_user_id: USER, plan: "pro" });
    db.error = { code: "08006", message: "connection failure" };
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const res = await post(itemEvent("subscriptionItem.ended"));
    expect(res.status).toBe(500);
    log.mockRestore();
  });

  describe("late or out-of-order events (the plan comes from Clerk now)", () => {
    it("keeps a re-subscribed owner Pro when the old item's `ended` arrives late", async () => {
      // Canceled, then subscribed again: Clerk now has a new active Pro item.
      clerk.subs.set(USER, [
        { status: "ended", plan: { slug: "pro" } },
        { status: "active", plan: { slug: "pro" } },
      ]);
      db.rows.set(USER, { clerk_user_id: USER, plan: "free" });
      await post(itemEvent("subscriptionItem.active"));
      expect(planOf()).toBe("pro");

      const late = await post(itemEvent("subscriptionItem.ended"));
      expect(late.status).toBe(200);
      expect(planOf()).toBe("pro");
      expect(track).toHaveBeenCalledTimes(1);
    });

    it("keeps Pro on an early `ended` retry while the canceled item's period runs", async () => {
      clerk.subs.set(USER, proCanceled);
      db.rows.set(USER, { clerk_user_id: USER, plan: "pro" });
      const res = await post(itemEvent("subscriptionItem.ended"));
      expect(res.status).toBe(200);
      expect(planOf()).toBe("pro");
    });

    it("does not set Pro when a stale `active` arrives after the item ended", async () => {
      clerk.subs.set(USER, proEnded);
      db.rows.set(USER, { clerk_user_id: USER, plan: "free" });
      const res = await post(itemEvent("subscriptionItem.active"));
      expect(res.status).toBe(200);
      expect(planOf()).toBe("free");
      expect(track).not.toHaveBeenCalled();
    });

    it("sets Free when Clerk has no subscription for the payer (404)", async () => {
      db.rows.set(USER, { clerk_user_id: USER, plan: "pro" });
      const res = await post(itemEvent("subscriptionItem.active"));
      expect(res.status).toBe(200);
      expect(planOf()).toBe("free");
    });

    it("answers 500 with no write when Clerk can't be read, so Clerk retries", async () => {
      clerk.subs.set(USER, "down");
      db.rows.set(USER, { clerk_user_id: USER, plan: "free" });
      const log = vi.spyOn(console, "error").mockImplementation(() => {});
      const res = await post(itemEvent("subscriptionItem.active"));
      expect(res.status).toBe(500);
      expect(db.writes).toBe(0);
      expect(planOf()).toBe("free");
      expect(JSON.stringify(log.mock.calls)).not.toContain(USER);
      log.mockRestore();
    });
  });
});
