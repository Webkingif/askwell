import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

// CORS by route (project.md §8, §9 CORS): the public widget routes allow any
// origin and answer the preflight; owner routes and the Clerk webhook send no
// Access-Control-Allow-Origin, so a foreign site can't read their responses.

vi.mock("server-only", () => ({}));
// /api/posthog-config waits for a real request; there's none in a unit test.
vi.mock("next/server", async (importOriginal) => ({
  ...(await importOriginal<typeof import("next/server")>()),
  connection: async () => {},
}));

// Signed out: owner routes answer 401 before touching anything else; the
// webhook answers 400 (bad signature). /api/posthog-config is public, same
// origin only, and answers 200 with no ACAO.
vi.mock("@clerk/nextjs/server", () => ({
  auth: async () => ({ userId: null }),
  clerkClient: async () => {
    throw new Error("not used");
  },
}));
vi.mock("@clerk/nextjs/webhooks", () => ({
  verifyWebhook: async () => {
    throw new Error("No matching signature found");
  },
}));

const chat = vi.hoisted(() => ({
  result: { status: 200, body: { conversationId: "c", reply: "hi" } } as {
    status: number;
    body: unknown;
  },
}));
vi.mock("../../lib/chat/handle-chat", () => ({
  handleChat: async () => chat.result,
}));
vi.mock("../../lib/widget-config", () => ({
  getWidgetConfigByKey: async () => null,
}));

const FOREIGN = "https://customer-site.example";
const WEB = join(import.meta.dirname, "../..");
const API = join(WEB, "app/api");
const METHODS = ["GET", "POST", "PUT", "PATCH", "DELETE"] as const;

function routeFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return routeFiles(path);
    return name === "route.ts" ? [path] : [];
  });
}

/** `/api/...` path of a route file, with dynamic segments filled in. */
function urlPath(file: string): string {
  const dir = relative(join(WEB, "app"), file)
    .replaceAll("\\", "/")
    .replace(/\/route\.ts$/, "");
  return `/${dir.replace(/\[[^\]]+\]/g, "aaaaaaaa-0000-4000-8000-000000000001")}`;
}

const isWidget = (file: string) =>
  urlPath(file).startsWith("/api/widget/");

const allRoutes = routeFiles(API);
const closedRoutes = allRoutes.filter((f) => !isWidget(f));

type Handler = (req: NextRequest, ctx: unknown) => Promise<Response> | Response;

const ctx = {
  params: Promise.resolve({ id: "aaaaaaaa-0000-4000-8000-000000000001" }),
};

function request(path: string, method: string, headers: HeadersInit = {}) {
  return new NextRequest(`http://localhost${path}`, {
    method,
    headers: { Origin: FOREIGN, ...headers },
    body:
      method === "GET" || method === "OPTIONS" || method === "DELETE"
        ? undefined
        : "{}",
  });
}

beforeEach(() => {
  chat.result = { status: 200, body: { conversationId: "c", reply: "hi" } };
});

describe("the route list", () => {
  it("finds both widget routes and the owner and system routes", () => {
    const paths = allRoutes.map(urlPath);
    expect(paths).toEqual(
      expect.arrayContaining([
        "/api/widget/config",
        "/api/widget/chat",
        "/api/projects",
        "/api/clerk/webhook",
      ]),
    );
    expect(closedRoutes.length).toBeGreaterThanOrEqual(9);
  });
});

describe("public widget routes: any origin", () => {
  it.each([
    ["config", "GET"],
    ["chat", "POST"],
  ])("/api/widget/%s answers the preflight from another origin", async (name, method) => {
    const route = (await import(`../../app/api/widget/${name}/route`)) as {
      OPTIONS: () => Response;
    };
    const res = route.OPTIONS();
    expect(res.status).toBe(204);
    expect(res.headers.get("access-control-allow-origin")).toBe("*");
    expect(res.headers.get("access-control-allow-methods")).toContain(method);
    expect(res.headers.get("access-control-allow-headers")).toMatch(
      /content-type/i,
    );
    // No credentials: "*" and cookies don't mix, and the routes read none.
    expect(res.headers.get("access-control-allow-credentials")).toBeNull();
  });

  it("GET /api/widget/config sends ACAO * on success and on a 404", async () => {
    const route = await import("../../app/api/widget/config/route");
    const res = await route.GET(
      request("/api/widget/config?key=pk_unknown00000000000000", "GET"),
    );
    expect(res.status).toBe(404);
    expect(res.headers.get("access-control-allow-origin")).toBe("*");
  });

  it.each([
    [200, { conversationId: "c", reply: "hi" }],
    [429, { error: { code: "rate_limited", message: "x" } }],
    [400, { error: { code: "invalid_request", message: "x" } }],
  ])("POST /api/widget/chat sends ACAO * with a %i", async (status, body) => {
    chat.result = { status, body };
    const route = await import("../../app/api/widget/chat/route");
    const res = await route.POST(request("/api/widget/chat", "POST"));
    expect(res.status).toBe(status);
    expect(res.headers.get("access-control-allow-origin")).toBe("*");
    expect(res.headers.get("access-control-allow-credentials")).toBeNull();
  });
});

describe("owner and system routes: no cross-origin access", () => {
  it.each(closedRoutes.map((f) => [urlPath(f), f]))(
    "%s sends no Access-Control-Allow-Origin to another origin",
    async (path, file) => {
      const route = (await import(file)) as Partial<
        Record<(typeof METHODS)[number] | "OPTIONS", Handler>
      >;
      // No OPTIONS handler: Next's default preflight answer has no ACAO.
      expect(route.OPTIONS).toBeUndefined();
      const methods = METHODS.filter((m) => typeof route[m] === "function");
      expect(methods.length).toBeGreaterThan(0);
      for (const method of methods) {
        const res = await route[method]!(request(path, method), ctx);
        if (path !== "/api/posthog-config") {
          expect(res.status, `${method} ${path}`).toBeGreaterThanOrEqual(400);
        }
        expect(
          res.headers.get("access-control-allow-origin"),
          `${method} ${path}`,
        ).toBeNull();
      }
    },
  );

  it.each(closedRoutes.map((f) => [urlPath(f), f]))(
    "%s never sets CORS headers in its source",
    (_path, file) => {
      expect(readFileSync(file, "utf8")).not.toMatch(/Access-Control-/i);
    },
  );
});
