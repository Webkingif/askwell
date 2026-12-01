import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderToReadableStream } from "react-dom/server";
import { DEFAULT_WIDGET_CONFIG, type WidgetConfig } from "@askwell/shared";

vi.mock("server-only", () => ({}));
vi.mock("next/server", () => ({ connection: async () => {} }));

const MINE = "aaaaaaaa-0000-4000-8000-000000000001";
const THEIRS = "bbbbbbbb-0000-4000-8000-000000000001";

const SAVED: WidgetConfig = {
  ...DEFAULT_WIDGET_CONFIG,
  label: "Saved label",
  showBadge: false,
};

const mocks = vi.hoisted(() => ({
  plan: "free" as "free" | "pro",
  saved: vi.fn<(id: string) => Promise<unknown>>(),
}));
vi.mock("../../lib/customize", () => ({
  getSavedWidgetConfig: (id: string) => mocks.saved(id),
}));
vi.mock("../../lib/accounts", () => ({
  ensureAccount: async () => ({ clerk_user_id: "user_a", plan: mocks.plan }),
}));

const { default: CustomizePage, metadata } =
  await import("../../app/dashboard/projects/[projectId]/customize/page");

async function renderPage(projectId: string): Promise<string> {
  const stream = await renderToReadableStream(
    <CustomizePage
      params={Promise.resolve({ projectId })}
      searchParams={Promise.resolve({})}
    />,
  );
  await stream.allReady;
  return new Response(stream).text();
}

beforeEach(() => {
  mocks.plan = "free";
  mocks.saved.mockReset();
  mocks.saved.mockImplementation(async (id) => (id === MINE ? SAVED : null));
});

describe("Customize page", () => {
  it("has a short title", () => {
    expect(metadata.title).toBe("Customize");
  });

  it("Free: locked form, upgrade prompt, default preview with the badge", async () => {
    const html = await renderPage(MINE);
    expect(mocks.saved).toHaveBeenCalledWith(MINE);
    expect(html).toContain("Upgrade to Pro");
    expect(html).toContain("/dashboard/billing");
    expect(html).toContain(DEFAULT_WIDGET_CONFIG.label);
    expect(html).not.toContain("Saved label");
    expect(html).toContain('data-testid="preview-badge"');
    expect(html).not.toContain("Save changes");
  });

  it("Pro: the saved config, a Save button, no prompt", async () => {
    mocks.plan = "pro";
    const html = await renderPage(MINE);
    expect(html).toContain("Saved label");
    expect(html).toContain("Save changes");
    expect(html).not.toContain("Upgrade to Pro");
    expect(html).not.toContain('data-testid="preview-badge"');
  });

  it("shows not found for another owner's project or a bad id", async () => {
    expect(await renderPage(THEIRS)).toContain("Project not found");
    expect(await renderPage("nope")).toContain("Project not found");
    expect(mocks.saved).not.toHaveBeenCalledWith("nope");
  });

  it("shows an error state when loading fails", async () => {
    mocks.saved.mockRejectedValue(new Error("boom"));
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    expect(await renderPage(MINE)).toContain(
      "We couldn&#x27;t load your widget settings",
    );
    log.mockRestore();
  });
});
