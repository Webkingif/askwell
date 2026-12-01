import { apiErrorSchema } from "@askwell/shared";
import { describe, expect, it } from "vitest";
import {
  FORBIDDEN_STATUS,
  authDecision,
  crossOriginBody,
  isCrossOriginOwnerMutation,
  routeAccess,
  UNAUTHORIZED_STATUS,
  unauthorizedBody,
} from "../../lib/auth/routes";

describe("routeAccess", () => {
  it.each(["/dashboard", "/dashboard/", "/dashboard/projects/123"])(
    "protects the page %s",
    (path) => expect(routeAccess(path)).toBe("owner-page"),
  );

  it.each([
    "/api/projects",
    "/api/projects/abc/knowledge",
    "/api/knowledge/abc",
    "/api/conversations/abc",
    "/api",
    "/api/widget", // only paths below /api/widget/ are public
    "/api/clerk", // only the webhook itself is public
    "/api/clerk/webhook/extra",
  ])("protects the owner API %s", (path) =>
    expect(routeAccess(path)).toBe("owner-api"),
  );

  it.each([
    "/api/widget/config",
    "/api/widget/chat",
    "/api/clerk/webhook",
    "/api/posthog-config",
  ])("leaves the public API %s open", (path) =>
    expect(routeAccess(path)).toBe("public"),
  );

  it.each([
    "/",
    "/sign-in",
    "/sign-in/factor-one",
    "/sign-up",
    "/sign-up/verify-email-address",
    "/embed",
    "/ui",
    "/dashboardx",
    "/apis",
  ])("leaves the page %s open", (path) =>
    expect(routeAccess(path)).toBe("public"),
  );
});

describe("authDecision", () => {
  it("redirects a signed-out visitor away from /dashboard", () => {
    expect(authDecision("/dashboard", false)).toBe("redirect-to-sign-in");
  });

  it("answers a signed-out owner API call with 401, not a redirect", () => {
    expect(authDecision("/api/projects", false)).toBe("unauthorized");
  });

  it("lets signed-in owners through", () => {
    expect(authDecision("/dashboard", true)).toBe("allow");
    expect(authDecision("/api/projects", true)).toBe("allow");
  });

  it("never blocks public routes", () => {
    expect(authDecision("/api/widget/config", false)).toBe("allow");
    expect(authDecision("/", false)).toBe("allow");
    expect(authDecision("/sign-in", false)).toBe("allow");
  });

  it("lets Clerk's webhook through with no session: its signature is the auth", () => {
    expect(authDecision("/api/clerk/webhook", false)).toBe("allow");
  });
});

describe("unauthorizedBody", () => {
  it("is an ApiError with code unauthorized and status 401", () => {
    const body = unauthorizedBody();
    expect(apiErrorSchema.parse(body)).toEqual(body);
    expect(body.error.code).toBe("unauthorized");
    expect(UNAUTHORIZED_STATUS).toBe(401);
  });
});

describe("isCrossOriginOwnerMutation (audit #57 F3)", () => {
  const OWN = "https://app.example";
  const check = (
    pathname: string,
    method: string,
    origin: string | null,
  ) => isCrossOriginOwnerMutation({ pathname, method, origin, ownOrigin: OWN });

  it.each(["POST", "PUT", "PATCH", "DELETE", "post", "delete"])(
    "blocks a foreign-Origin %s to an owner API route",
    (method) => {
      expect(check("/api/projects", method, "https://evil.example")).toBe(true);
    },
  );

  it.each([
    "/api/projects",
    "/api/projects/abc",
    "/api/projects/abc/config",
    "/api/projects/abc/knowledge",
    "/api/projects/abc/knowledge/upload-url",
    "/api/projects/abc/knowledge/finalize",
    "/api/knowledge/abc",
  ])("covers %s", (path) => {
    expect(check(path, "POST", "https://evil.example")).toBe(true);
  });

  it("treats Origin: null as foreign", () => {
    expect(check("/api/projects", "POST", "null")).toBe(true);
  });

  it.each([
    "http://app.example", // scheme differs
    "https://app.example:8443", // port differs
    "https://evil.app.example", // subdomain
    "https://app.example.evil.example",
  ])("treats %s as another origin", (origin) => {
    expect(check("/api/projects", "POST", origin)).toBe(true);
  });

  it("lets a same-origin mutation through", () => {
    expect(check("/api/projects", "POST", OWN)).toBe(false);
    expect(check("/api/projects/abc", "DELETE", OWN)).toBe(false);
  });

  it("lets a mutation with no Origin through (server tools)", () => {
    expect(check("/api/projects", "POST", null)).toBe(false);
  });

  it.each(["GET", "HEAD", "OPTIONS"])(
    "never blocks a %s, whatever its Origin",
    (method) => {
      expect(check("/api/projects", method, "https://evil.example")).toBe(false);
    },
  );

  it.each(["/api/widget/chat", "/api/widget/config", "/api/clerk/webhook"])(
    "never blocks the public route %s",
    (path) => {
      expect(check(path, "POST", "https://evil.example")).toBe(false);
    },
  );

  it("leaves pages alone (Next checks Server Action origins itself)", () => {
    expect(check("/dashboard", "POST", "https://evil.example")).toBe(false);
  });
});

describe("crossOriginBody", () => {
  it("is an ApiError with code forbidden and status 403", () => {
    const body = crossOriginBody();
    expect(apiErrorSchema.parse(body)).toEqual(body);
    expect(body.error.code).toBe("forbidden");
    expect(FORBIDDEN_STATUS).toBe(403);
  });
});
