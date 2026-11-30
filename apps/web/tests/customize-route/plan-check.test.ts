import { describe, expect, it } from "vitest";
import {
  canCustomize,
  disallowedConfigFields,
} from "../../lib/customize/plan-check";

describe("disallowedConfigFields", () => {
  it("Free may not save any locked field", () => {
    expect(
      disallowedConfigFields("free", {
        buttonColor: "#ff0000",
        position: "top-left",
        label: "Help",
        animation: "slide",
        headerText: "Hi",
        showBadge: false,
      }),
    ).toEqual([
      "buttonColor",
      "position",
      "label",
      "animation",
      "headerText",
      "showBadge",
    ]);
  });

  it("Free may save nothing, not even the values it already has", () => {
    expect(
      disallowedConfigFields("free", { animation: "fade", showBadge: true }),
    ).toEqual(["animation", "showBadge"]);
  });

  it("canCustomize: Free can't, Pro can (read from PLAN_LIMITS)", () => {
    expect(canCustomize("free")).toBe(false);
    expect(canCustomize("pro")).toBe(true);
  });

  it("Pro may save every field", () => {
    expect(
      disallowedConfigFields("pro", {
        buttonColor: "#ff0000",
        position: "top-left",
        label: "Help",
        animation: "scale",
        headerText: "Hi",
        showBadge: false,
      }),
    ).toEqual([]);
  });
});
