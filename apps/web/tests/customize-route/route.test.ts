import { beforeEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_WIDGET_CONFIG } from "@askwell/shared";
import { addProject, configOf, resetStore, store } from "./fake-db";

vi.mock("server-only", () => ({}));

const clerk = vi.hoisted(() => ({ userId: null as string | null }));
vi.mock("@clerk/nextjs/server", () => ({
  auth: async () => ({ userId: clerk.userId }),
}));

vi.mock("../../lib/supabase/owner", () => import("./fake-db"));
vi.mock("../../lib/supabase/service", () => import("./fake-db"));
vi.mock("../../lib/analytics/events", () => ({ track: vi.fn() }));

// ensureAccount has its own tests; here it returns the stored plan.
vi.mock("../../lib/accounts", async (importOriginal) => {
  const real = await importOriginal<typeof import("../../lib/accounts")>();
  return {
    ...real,
    ensureAccount: async () => {
      if (!clerk.userId) throw new real.NotSignedInError();
      return {
        clerk_user_id: clerk.userId,
        plan: store.plans.get(clerk.userId) ?? "free",
      };
    },
  };
});

const route = await import("../../app/api/projects/[id]/config/route");

const A = "user_a";
const B = "user_b";
const MISSING_ID = "99999999-0000-4000-8000-000000000000";

function signIn(id: string | null) {
  clerk.userId = id;
  store.sub = id;
}

async function patch(id: string, body: unknown) {
  const res = await route.PATCH(
    new Request(`http://localhost/api/projects/${id}/config`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: typeof body === "string" ? body : JSON.stringify(body),
    }),
    { params: Promise.resolve({ id }) },
  );
  return { status: res.status, body: (await res.json()) as unknown };
}

const errorBody = (code: string) => ({
  error: { code, message: expect.any(String) },
});

const serviceCalls = () => store.calls.filter((c) => c.startsWith("service:"));

beforeEach(() => {
  resetStore();
  signIn(null);
});

describe("PATCH /api/projects/:id/config", () => {
  it("401 without a session, before reading anything", async () => {
    const p = addProject(A);
    const res = await patch(p.id, { buttonColor: "#ff0000" });
    expect(res).toEqual({ status: 401, body: errorBody("unauthorized") });
    expect(store.calls).toEqual([]);
  });

  it.each([
    ["an empty body", {}],
    ["no JSON", "not json"],
    ["a bad color", { buttonColor: "red" }],
    ["an unknown position", { position: "middle" }],
    ["an empty label", { label: "   " }],
    ["a non-boolean badge", { showBadge: "no" }],
  ])("400 for %s, with no read or write", async (_name, body) => {
    const p = addProject(A);
    store.plans.set(A, "pro");
    signIn(A);
    const res = await patch(p.id, body);
    expect(res).toEqual({ status: 400, body: errorBody("invalid_request") });
    expect(store.calls).toEqual([]);
  });

  it("400 for a project id that isn't a UUID", async () => {
    signIn(A);
    const res = await patch("not-a-uuid", { buttonColor: "#ff0000" });
    expect(res).toEqual({ status: 400, body: errorBody("invalid_request") });
  });

  it("404 for another owner's project, with no write (even on Pro)", async () => {
    const theirs = addProject(B);
    store.plans.set(A, "pro");
    signIn(A);
    const res = await patch(theirs.id, { buttonColor: "#ff0000" });
    expect(res).toEqual({ status: 404, body: errorBody("not_found") });
    expect(serviceCalls()).toEqual([]);
    expect(configOf(theirs.id)?.button_color).toBe("#000000");
  });

  it("404 for a project that doesn't exist", async () => {
    store.plans.set(A, "pro");
    signIn(A);
    const res = await patch(MISSING_ID, { buttonColor: "#ff0000" });
    expect(res).toEqual({ status: 404, body: errorBody("not_found") });
  });

  it.each([
    ["buttonColor", { buttonColor: "#ff0000" }],
    ["position", { position: "top-left" }],
    ["label", { label: "Help" }],
    ["animation slide", { animation: "slide" }],
    ["headerText", { headerText: "Hi there" }],
    ["showBadge false", { showBadge: false }],
    ["a mix", { animation: "fade", buttonColor: "#ff0000" }],
    ["values Free already has", { animation: "fade", showBadge: true }],
  ])("Free → 402 plan_required for %s, with no write", async (_n, body) => {
    const p = addProject(A);
    signIn(A);
    const before = { ...configOf(p.id) };
    const res = await patch(p.id, body);
    expect(res).toEqual({ status: 402, body: errorBody("plan_required") });
    expect(serviceCalls()).toEqual([]);
    expect(configOf(p.id)).toEqual(before);
  });

  it("Pro → 200, saves only the sent fields, returns the full config", async () => {
    const p = addProject(A);
    store.plans.set(A, "pro");
    signIn(A);
    const res = await patch(p.id, { buttonColor: "#ff0000", showBadge: false });
    expect(res).toEqual({
      status: 200,
      body: {
        config: {
          ...DEFAULT_WIDGET_CONFIG,
          buttonColor: "#ff0000",
          showBadge: false,
        },
      },
    });
    expect(store.updates).toEqual([
      { button_color: "#ff0000", show_badge: false },
    ]);
    expect(configOf(p.id)).toMatchObject({
      button_color: "#ff0000",
      show_badge: false,
      label: "Chat with us",
    });
  });

  it("Pro may change every field", async () => {
    const p = addProject(A);
    store.plans.set(A, "pro");
    signIn(A);
    const all = {
      buttonColor: "#123abc",
      position: "top-left",
      label: "Questions?",
      animation: "scale",
      headerText: "We're here",
      showBadge: false,
    } as const;
    const res = await patch(p.id, all);
    expect(res).toEqual({ status: 200, body: { config: all } });
  });

  it("trims text fields before saving", async () => {
    const p = addProject(A);
    store.plans.set(A, "pro");
    signIn(A);
    const res = await patch(p.id, { label: "  Help  " });
    expect(res.status).toBe(200);
    expect(configOf(p.id)?.label).toBe("Help");
  });

  it("ignores a plan sent in the request: Free stays Free", async () => {
    const p = addProject(A);
    signIn(A);
    const res = await patch(p.id, { buttonColor: "#ff0000", plan: "pro" });
    expect(res).toEqual({ status: 402, body: errorBody("plan_required") });
    expect(serviceCalls()).toEqual([]);
  });

  it("drops unknown fields: a sent plan is never written", async () => {
    const p = addProject(A);
    store.plans.set(A, "pro");
    signIn(A);
    const res = await patch(p.id, { label: "Help", plan: "free", owner_id: B });
    expect(res.status).toBe(200);
    expect(store.updates).toEqual([{ label: "Help" }]);
  });

  it("500 without details when the save fails", async () => {
    const p = addProject(A);
    store.plans.set(A, "pro");
    signIn(A);
    store.serviceError = { code: "XX000", message: "boom pk_secret" };
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    const res = await patch(p.id, { label: "Help" });
    spy.mockRestore();
    expect(res).toEqual({ status: 500, body: errorBody("internal_error") });
    expect(JSON.stringify(res.body)).not.toContain("pk_secret");
  });
});
