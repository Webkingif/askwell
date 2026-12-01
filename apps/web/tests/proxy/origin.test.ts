import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

// The proxy's Origin check on owner mutations (project.md §9 CORS, audit #57
// F3), run through proxy.ts's own handler. clerkMiddleware is replaced by a
// wrapper that hands the handler a signed-in auth().

type Handler = (
  auth: () => Promise<{
    userId: string | null;
    redirectToSignIn: (o: unknown) => Response;
  }>,
  req: NextRequest,
) => Promise<Response | undefined>;

const clerk = vi.hoisted(() => ({
  authCalls: 0,
  userId: "user_owner" as string | null,
}));

vi.mock("@clerk/nextjs/server", () => ({
  clerkMiddleware: (handler: Handler) => (req: NextRequest) =>
    handler(async () => {
      clerk.authCalls += 1;
      return {
        userId: clerk.userId,
        redirectToSignIn: () => new Response(null, { status: 307 }),
      };
    }, req),
}));

const { default: proxy } = (await import("../../proxy")) as unknown as {
  default: (req: NextRequest) => Promise<Response | undefined>;
};

const APP = "https://app.example";
const EVIL = "https://evil.example";

function call(path: string, method: string, origin?: string) {
  const headers: Record<string, string> = { "content-type": "application/json" };
  if (origin !== undefined) headers.origin = origin;
  return proxy(
    new NextRequest(`${APP}${path}`, { method, headers, body: "{}" }),
  );
}

beforeEach(() => {
  clerk.authCalls = 0;
  clerk.userId = "user_owner";
});

describe("proxy: Origin check on owner mutations", () => {
  it("foreign Origin POST /api/projects → 403 forbidden, before any session lookup", async () => {
    const res = await call("/api/projects", "POST", EVIL);
    expect(res?.status).toBe(403);
    expect(await res!.json()).toEqual({
      error: { code: "forbidden", message: expect.any(String) },
    });
    expect(clerk.authCalls).toBe(0);
  });

  it.each([
    ["PATCH", "/api/projects/abc"],
    ["DELETE", "/api/projects/abc"],
    ["PATCH", "/api/projects/abc/config"],
    ["POST", "/api/projects/abc/knowledge"],
    ["DELETE", "/api/knowledge/abc"],
  ])("foreign Origin %s %s → 403", async (method, path) => {
    const res = await call(path, method, EVIL);
    expect(res?.status).toBe(403);
  });

  it("same Origin POST /api/projects → passes to auth", async () => {
    const res = await call("/api/projects", "POST", APP);
    expect(res).toBeUndefined(); // the proxy lets it through to the route
    expect(clerk.authCalls).toBe(1);
  });

  it("same Origin but signed out → the usual 401, not 403", async () => {
    clerk.userId = null;
    const res = await call("/api/projects", "POST", APP);
    expect(res?.status).toBe(401);
  });

  it("no Origin POST /api/projects → passes to auth", async () => {
    const res = await call("/api/projects", "POST");
    expect(res).toBeUndefined();
    expect(clerk.authCalls).toBe(1);
  });

  it("foreign Origin POST /api/widget/chat → not blocked", async () => {
    const res = await call("/api/widget/chat", "POST", EVIL);
    expect(res).toBeUndefined();
  });

  it("foreign Origin POST /api/clerk/webhook → not blocked", async () => {
    const res = await call("/api/clerk/webhook", "POST", EVIL);
    expect(res).toBeUndefined();
  });

  it("foreign Origin GET /api/projects → not blocked by the Origin check", async () => {
    const res = await proxy(
      new NextRequest(`${APP}/api/projects`, { headers: { origin: EVIL } }),
    );
    expect(res).toBeUndefined();
    expect(clerk.authCalls).toBe(1);
  });
});
