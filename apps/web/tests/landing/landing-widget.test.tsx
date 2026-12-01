// @vitest-environment happy-dom
// The widget script never loads in tests: treat it as loaded, without noise.
// @vitest-environment-options {"settings":{"handleDisabledFileLoadingAsSuccess":true}}
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, describe, expect, it } from "vitest";
import {
  LANDING_WIDGET_SRC,
  LandingWidget,
} from "../../components/landing/LandingWidget";

const KEY = "pk_landing_0123456789abcdef";
const BOOTED = Symbol.for("askwell.widget");

(
  globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

function widgetScripts() {
  return [...document.querySelectorAll("script")].filter((s) =>
    s.getAttribute("src")?.endsWith(LANDING_WIDGET_SRC),
  );
}

afterEach(() => {
  document.body.innerHTML = "";
});

describe("LandingWidget", () => {
  it("loads /widget.js with the key, like a customer's install tag", async () => {
    const root = createRoot(document.createElement("div"));
    await act(async () => root.render(<LandingWidget widgetKey={KEY} />));
    const [script, ...rest] = widgetScripts();
    expect(rest).toHaveLength(0);
    expect(script?.getAttribute("src")).toBe(LANDING_WIDGET_SRC);
    expect(script?.dataset.key).toBe(KEY);
    expect(script?.async).toBe(true);
    await act(async () => root.unmount());
  });

  it("removes the script, the button and the boot flag on unmount", async () => {
    const root = createRoot(document.createElement("div"));
    await act(async () => root.render(<LandingWidget widgetKey={KEY} />));
    // What the loader adds once it boots.
    document.body.appendChild(document.createElement("askwell-widget"));
    (window as Window & { [BOOTED]?: true })[BOOTED] = true;

    await act(async () => root.unmount());
    expect(widgetScripts()).toHaveLength(0);
    expect(document.querySelector("askwell-widget")).toBeNull();
    expect((window as Window & { [BOOTED]?: true })[BOOTED]).toBeUndefined();
  });
});
