// The route with Clerk's real verifyWebhook (no mock): a request signed the
// Svix way with CLERK_WEBHOOK_SIGNING_SECRET passes, anything else is 400.
import { createHmac, randomBytes } from "node:crypto";
import { NextRequest } from "next/server";
import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";

vi.mock("server-only", () => ({}));
const track = vi.hoisted(() => vi.fn());
vi.mock("../../lib/analytics/events", () => ({ track }));

vi.mock("@clerk/nextjs/server", () => ({
  clerkClient: async () => ({
    billing: {
      getUserBillingSubscription: async () => ({
        subscriptionItems: [{ status: "active", plan: { slug: "pro" } }],
      }),
    },
  }),
}));

const writes = vi.hoisted(() => ({ count: 0 }));
vi.mock("../../lib/supabase/service", () => ({
  createServiceClient: () => ({
    from: () => {
      const builder = {
        update: () => builder,
        eq: () => builder,
        neq: () => builder,
        select: async () => {
          writes.count += 1;
          return { data: [{ clerk_user_id: "user_owner" }], error: null };
        },
      };
      return builder;
    },
  }),
}));

const { POST } = await import("../../app/api/clerk/webhook/route");

const secretBytes = randomBytes(24);
const SECRET = `whsec_${secretBytes.toString("base64")}`;
let previousSecret: string | undefined;

beforeAll(() => {
  previousSecret = process.env.CLERK_WEBHOOK_SIGNING_SECRET;
  process.env.CLERK_WEBHOOK_SIGNING_SECRET = SECRET;
});
afterAll(() => {
  if (previousSecret === undefined)
    delete process.env.CLERK_WEBHOOK_SIGNING_SECRET;
  else process.env.CLERK_WEBHOOK_SIGNING_SECRET = previousSecret;
});
beforeEach(() => {
  writes.count = 0;
  track.mockClear();
});

const body = JSON.stringify({
  type: "subscriptionItem.active",
  object: "event",
  data: { plan: { slug: "pro" }, payer: { user_id: "user_owner" } },
});

function signedHeaders(payload: string, key = secretBytes) {
  const id = "msg_test";
  const timestamp = Math.floor(Date.now() / 1000).toString();
  const signature = createHmac("sha256", key)
    .update(`${id}.${timestamp}.${payload}`)
    .digest("base64");
  return {
    "content-type": "application/json",
    "svix-id": id,
    "svix-timestamp": timestamp,
    "svix-signature": `v1,${signature}`,
  };
}

const post = (headers: Record<string, string>, payload = body) =>
  POST(
    new NextRequest("http://localhost/api/clerk/webhook", {
      method: "POST",
      headers,
      body: payload,
    }),
  );

describe("POST /api/clerk/webhook signature (real verifyWebhook)", () => {
  it("accepts a correctly signed event and writes", async () => {
    const res = await post(signedHeaders(body));
    expect(res.status).toBe(200);
    expect(writes.count).toBeGreaterThan(0);
  });

  it("rejects an unsigned request with 400 and no write", async () => {
    const res = await post({ "content-type": "application/json" });
    expect(res.status).toBe(400);
    expect(writes.count).toBe(0);
  });

  it("rejects a request signed with another secret", async () => {
    const res = await post(signedHeaders(body, randomBytes(24)));
    expect(res.status).toBe(400);
    expect(writes.count).toBe(0);
  });

  it("rejects a tampered body", async () => {
    const headers = signedHeaders(body);
    const res = await post(headers, body.replace("user_owner", "user_other"));
    expect(res.status).toBe(400);
    expect(writes.count).toBe(0);
  });
});
