import { isValidElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";

const connection = vi.hoisted(() => vi.fn(async () => {}));
vi.mock("next/server", () => ({ connection }));

import {
  DemoBody,
  DemoMock,
  LandingWidget,
  landingWidgetKey,
  SAMPLE_QUESTIONS,
} from "../../components/landing";

const KEY = "pk_landing_0123456789abcdef";

afterEach(() => {
  vi.unstubAllEnvs();
  connection.mockClear();
});

/** Every component function in the element tree DemoBody returns. */
function componentsIn(node: unknown): unknown[] {
  if (!isValidElement(node)) return [];
  const props = node.props as { children?: unknown };
  const kids = [props.children].flat();
  return [node.type, ...kids.flatMap(componentsIn)];
}

async function body() {
  const el = await DemoBody();
  if (typeof el.type === "function" && el.type !== DemoMock) {
    // Expand LivePanel one level to see what it renders.
    const inner = (el.type as (p: unknown) => unknown)(el.props);
    return { el, types: componentsIn(inner) };
  }
  return { el, types: componentsIn(el) };
}

describe("landingWidgetKey", () => {
  it.each([
    ["unset", undefined],
    ["empty", ""],
    ["blank", "   "],
    ["not a public key", "sk_live_0123456789abcdef"],
    ["markup", 'pk_"><script>alert(1)</script>'],
  ])("is null when %s", (_, value) => {
    expect(landingWidgetKey({ LANDING_WIDGET_KEY: value })).toBeNull();
  });

  it("returns a valid public key, trimmed", () => {
    expect(landingWidgetKey({ LANDING_WIDGET_KEY: ` ${KEY}\n` })).toBe(KEY);
  });
});

describe("DemoBody", () => {
  it("shows the static mock and loads no widget when the key is unset", async () => {
    vi.stubEnv("LANDING_WIDGET_KEY", "");
    const { el, types } = await body();
    expect(el.type).toBe(DemoMock);
    expect(types).not.toContain(LandingWidget);
  });

  it("reads the key at request time, after connection()", async () => {
    // The module is already imported: a value set now must still be seen.
    vi.stubEnv("LANDING_WIDGET_KEY", KEY);
    const { types } = await body();
    expect(connection).toHaveBeenCalledOnce();
    expect(types).toContain(LandingWidget);

    vi.stubEnv("LANDING_WIDGET_KEY", "");
    expect((await body()).el.type).toBe(DemoMock);
  });

  it("points to the button in the corner and suggests questions", async () => {
    vi.stubEnv("LANDING_WIDGET_KEY", KEY);
    const html = renderToStaticMarkup(await DemoBody());
    expect(html).toContain("chat button in the corner");
    for (const q of SAMPLE_QUESTIONS) expect(html).toContain(q);
    // The live panel replaces the static mock.
    expect(html).not.toContain("Static preview");
    // The key only reaches the client component, never server-rendered HTML.
    expect(html).not.toContain(KEY);
    expect(html).not.toContain("<script");
  });
});
