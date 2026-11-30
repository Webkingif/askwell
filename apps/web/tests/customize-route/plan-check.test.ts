import { describe, expect, it } from "vitest";
import { disallowedConfigFields } from "../../lib/customize/plan-check";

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

  it("Free may keep the values its plan allows (fade, badge shown)", () => {
    expect(
      disallowedConfigFields("free", { animation: "fade", showBadge: true }),
    ).toEqual([]);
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
