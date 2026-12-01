// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import {
  DEFAULT_WIDGET_CONFIG,
  type Plan,
  type WidgetConfig,
} from "@askwell/shared";

const { CustomizeForm, RELOAD_NOTE } =
  await import("../../components/customize");

const PROJECT = "aaaaaaaa-0000-4000-8000-000000000001";

/** A Pro owner's saved config, different from every default. */
const CUSTOM: WidgetConfig = {
  buttonColor: "#123abc",
  position: "top-left",
  label: "Questions?",
  animation: "slide",
  headerText: "We're here",
  showBadge: false,
};

const fetchMock = vi.fn<typeof fetch>();
const reply = (status: number, body: unknown) =>
  fetchMock.mockResolvedValueOnce(
    new Response(JSON.stringify(body), {
      status,
      headers: { "content-type": "application/json" },
    }),
  );

function renderForm(plan: Plan, saved: WidgetConfig = DEFAULT_WIDGET_CONFIG) {
  return render(
    <CustomizeForm projectId={PROJECT} saved={{ ...saved }} plan={plan} />,
  );
}

const previewButton = () => screen.getByTestId("preview-button");
const isDisabled = (el: HTMLElement) => (el as HTMLInputElement).disabled;
const value = (el: HTMLElement) => (el as HTMLInputElement).value;
const text = (el: HTMLElement | null) => el?.textContent ?? "";
const preview = () => screen.getByTestId("widget-preview");
const saveButton = () => screen.getByRole("button", { name: /save changes/i });
const sentBody = (call = 0) =>
  JSON.parse(String(fetchMock.mock.calls[call]?.[1]?.body)) as unknown;

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("Customize form: Free", () => {
  it("locks every field and shows the upgrade prompt", () => {
    renderForm("free");
    for (const field of [
      screen.getByLabelText("Button color"),
      screen.getByLabelText("Hex color"),
      screen.getByLabelText("Button label"),
      screen.getByLabelText("Header text"),
      screen.getByLabelText(/Powered by/),
      screen.getByLabelText("Top left"),
      screen.getByLabelText("Scale"),
    ]) {
      expect(isDisabled(field)).toBe(true);
    }
    const prompt = screen.getByRole("alert");
    expect(text(prompt)).toContain("Pro feature");
    expect(
      screen.getByRole("link", { name: "Upgrade to Pro" }).getAttribute("href"),
    ).toBe("/dashboard/billing");
    expect(screen.queryByRole("button", { name: /save changes/i })).toBeNull();
  });

  it("previews what Free visitors get: defaults and the badge, not the saved config", () => {
    renderForm("free", CUSTOM);
    expect(text(previewButton())).toContain(DEFAULT_WIDGET_CONFIG.label);
    expect(previewButton().dataset.color).toBe("#000000");
    expect(preview().getAttribute("data-position")).toBe("bottom-right");
    expect(preview().getAttribute("data-animation")).toBe("fade");
    expect(text(screen.getByTestId("preview-header"))).toContain(
      DEFAULT_WIDGET_CONFIG.headerText,
    );
    expect(text(screen.getByTestId("preview-badge"))).toContain(
      "Powered by Askwell",
    );
  });
});

describe("Customize form: Pro", () => {
  it("shows the saved config, no prompt, and the reload note", () => {
    renderForm("pro", CUSTOM);
    expect(value(screen.getByLabelText("Button label"))).toBe("Questions?");
    expect(isDisabled(screen.getByLabelText("Button label"))).toBe(false);
    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.getByText(RELOAD_NOTE)).toBeTruthy();
    expect(screen.queryByTestId("preview-badge")).toBeNull();
    // Nothing changed yet.
    expect(isDisabled(saveButton())).toBe(true);
  });

  it("editing each field updates the preview live", async () => {
    const user = userEvent.setup();
    renderForm("pro");

    const hex = screen.getByLabelText("Hex color");
    await user.clear(hex);
    await user.type(hex, "#ff0000");
    expect(previewButton().dataset.color).toBe("#ff0000");
    // Dark text on a light button, like the widget.
    expect(previewButton().dataset.textColor).toBe("#000000");

    fireEvent.input(screen.getByLabelText("Button color"), {
      target: { value: "#0000ff" },
    });
    expect(previewButton().dataset.color).toBe("#0000ff");
    expect(value(hex)).toBe("#0000ff");

    await user.click(screen.getByLabelText("Top left"));
    expect(preview().getAttribute("data-position")).toBe("top-left");

    const label = screen.getByLabelText("Button label");
    await user.clear(label);
    await user.type(label, "Need help?");
    expect(text(previewButton())).toContain("Need help?");

    await user.click(screen.getByLabelText("Scale"));
    expect(preview().getAttribute("data-animation")).toBe("scale");

    const header = screen.getByLabelText("Header text");
    await user.clear(header);
    await user.type(header, "Hello there");
    expect(text(screen.getByTestId("preview-header"))).toContain("Hello there");

    expect(screen.getByTestId("preview-badge")).toBeTruthy();
    await user.click(screen.getByLabelText(/Powered by/));
    expect(screen.queryByTestId("preview-badge")).toBeNull();
  });

  it("renders text as text, never HTML", async () => {
    const user = userEvent.setup();
    renderForm("pro");
    const label = screen.getByLabelText("Button label");
    await user.clear(label);
    await user.type(label, "<b>hi</b>");
    expect(text(previewButton())).toContain("<b>hi</b>");
    expect(previewButton().querySelector("b")).toBeNull();
  });

  it("Save sends only the changed fields, then shows Saved", async () => {
    const user = userEvent.setup();
    renderForm("pro", CUSTOM);
    const hex = screen.getByLabelText("Hex color");
    await user.clear(hex);
    await user.type(hex, "#ff0000");
    await user.click(screen.getByLabelText(/Powered by/));

    const savedConfig = { ...CUSTOM, buttonColor: "#ff0000", showBadge: true };
    reply(200, { config: savedConfig });
    await user.click(saveButton());

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe(`/api/projects/${PROJECT}/config`);
    expect(init?.method).toBe("PATCH");
    expect(sentBody()).toEqual({ buttonColor: "#ff0000", showBadge: true });
    expect(text(await screen.findByRole("status"))).toContain("Saved");
    // Back to nothing to save.
    expect(isDisabled(saveButton())).toBe(true);
  });

  it("shows Saving while the request runs", async () => {
    const user = userEvent.setup();
    renderForm("pro");
    let resolve!: (r: Response) => void;
    fetchMock.mockReturnValueOnce(new Promise((r) => (resolve = r)));
    await user.click(screen.getByLabelText("Slide"));
    await user.click(saveButton());
    const busy = screen.getByRole("button", { name: /saving/i });
    expect(busy.getAttribute("aria-busy")).toBe("true");
    resolve(
      new Response(
        JSON.stringify({
          config: { ...DEFAULT_WIDGET_CONFIG, animation: "slide" },
        }),
        { status: 200 },
      ),
    );
    expect(text(await screen.findByRole("status"))).toContain("Saved");
  });

  it("402 → locks the form and shows the upgrade prompt", async () => {
    const user = userEvent.setup();
    renderForm("pro");
    await user.click(screen.getByLabelText("Top left"));
    reply(402, {
      error: {
        code: "plan_required",
        message: "Customizing is a Pro feature.",
      },
    });
    await user.click(saveButton());
    expect(text(await screen.findByRole("alert"))).toContain("Pro feature");
    expect(screen.getByRole("link", { name: "Upgrade to Pro" })).toBeTruthy();
    expect(isDisabled(screen.getByLabelText("Button label"))).toBe(true);
  });

  it.each([
    [
      400,
      { error: { code: "invalid_request", message: "Not valid." } },
      "Not valid.",
    ],
    [
      500,
      { error: { code: "internal_error", message: "Server broke." } },
      "Server broke.",
    ],
    [500, "not json", "Something went wrong. Try again."],
  ])("%i → error state, form stays editable", async (status, body, message) => {
    const user = userEvent.setup();
    renderForm("pro");
    await user.click(screen.getByLabelText("Top left"));
    reply(status, body);
    await user.click(saveButton());
    expect(text(await screen.findByRole("alert"))).toContain(message);
    expect(isDisabled(screen.getByLabelText("Button label"))).toBe(false);
    expect(isDisabled(saveButton())).toBe(false);
  });

  it("a network failure → error state", async () => {
    const user = userEvent.setup();
    renderForm("pro");
    await user.click(screen.getByLabelText("Top left"));
    fetchMock.mockRejectedValueOnce(new TypeError("offline"));
    await user.click(saveButton());
    expect(text(await screen.findByRole("alert"))).toContain(
      "couldn't reach the server",
    );
  });

  it("an invalid hex blocks Save and explains why", async () => {
    const user = userEvent.setup();
    renderForm("pro");
    const hex = screen.getByLabelText("Hex color");
    await user.clear(hex);
    await user.type(hex, "#ff");
    expect(screen.getByText(/6-digit hex color/)).toBeTruthy();
    expect(hex.getAttribute("aria-invalid")).toBe("true");
    expect(isDisabled(saveButton())).toBe(true);
    // The preview keeps the saved color until the hex is valid.
    expect(previewButton().dataset.color).toBe("#000000");
    await user.type(hex, "0000");
    expect(isDisabled(saveButton())).toBe(false);
  });

  it("an empty label or header blocks Save", async () => {
    const user = userEvent.setup();
    renderForm("pro");
    await user.clear(screen.getByLabelText("Button label"));
    expect(isDisabled(saveButton())).toBe(true);
    expect(screen.getByText(/Use 1 to 40 characters/)).toBeTruthy();
    await user.type(screen.getByLabelText("Button label"), "Hi");
    await user.clear(screen.getByLabelText("Header text"));
    expect(isDisabled(saveButton())).toBe(true);
    await waitFor(() => expect(fetchMock).not.toHaveBeenCalled());
  });
});
