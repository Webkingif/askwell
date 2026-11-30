import { describe, expect, it } from "vitest";
import { DEFAULT_WIDGET_CONFIG } from "@askwell/shared";
import {
  changedFields,
  fieldErrors,
  planCanCustomize,
  textColorFor,
} from "../../components/customize/config";

describe("customize config helpers", () => {
  it("planCanCustomize: Free can't, Pro can", () => {
    expect(planCanCustomize("free")).toBe(false);
    expect(planCanCustomize("pro")).toBe(true);
  });

  it("changedFields keeps only what differs", () => {
    expect(changedFields(DEFAULT_WIDGET_CONFIG, DEFAULT_WIDGET_CONFIG)).toEqual(
      {},
    );
    expect(
      changedFields(DEFAULT_WIDGET_CONFIG, {
        ...DEFAULT_WIDGET_CONFIG,
        label: "Hi",
        showBadge: false,
      }),
    ).toEqual({ label: "Hi", showBadge: false });
  });

  it("fieldErrors names each invalid field", () => {
    expect(fieldErrors(DEFAULT_WIDGET_CONFIG)).toEqual({});
    const errors = fieldErrors({
      ...DEFAULT_WIDGET_CONFIG,
      buttonColor: "red",
      label: " ",
      headerText: "x".repeat(61),
    });
    expect(Object.keys(errors).sort()).toEqual([
      "buttonColor",
      "headerText",
      "label",
    ]);
  });

  it("textColorFor picks black on light, white on dark (like the widget)", () => {
    expect(textColorFor("#ffffff")).toBe("#000000");
    expect(textColorFor("#ff0000")).toBe("#000000");
    expect(textColorFor("#000000")).toBe("#ffffff");
    expect(textColorFor("#0000ff")).toBe("#ffffff");
  });
});
