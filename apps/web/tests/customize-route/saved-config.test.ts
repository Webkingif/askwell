import { beforeEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_WIDGET_CONFIG } from "@askwell/shared";
import { addProject, configOf, resetStore, store } from "./fake-db";

vi.mock("server-only", () => ({}));
vi.mock("../../lib/supabase/owner", () => import("./fake-db"));
vi.mock("../../lib/supabase/service", () => import("./fake-db"));
vi.mock("../../lib/analytics/events", () => ({ track: vi.fn() }));

const { getSavedWidgetConfig } = await import("../../lib/customize");

beforeEach(() => resetStore());

describe("getSavedWidgetConfig", () => {
  it("returns the owner's saved config through the owner client", async () => {
    const p = addProject("user_a");
    store.sub = "user_a";
    expect(await getSavedWidgetConfig(p.id)).toEqual(DEFAULT_WIDGET_CONFIG);
    expect(store.calls).toEqual(["owner:widget_configs:select"]);
  });

  it("returns the saved values, not plan-applied ones (a Free owner's red stays red)", async () => {
    const p = addProject("user_a");
    Object.assign(configOf(p.id)!, {
      button_color: "#ff0000",
      show_badge: false,
    });
    store.plans.set("user_a", "free");
    store.sub = "user_a";
    expect(await getSavedWidgetConfig(p.id)).toMatchObject({
      buttonColor: "#ff0000",
      showBadge: false,
    });
  });

  it("returns null for another owner's project (RLS hides it)", async () => {
    const p = addProject("user_b");
    store.sub = "user_a";
    expect(await getSavedWidgetConfig(p.id)).toBeNull();
  });

  it("returns null when signed out", async () => {
    const p = addProject("user_a");
    expect(await getSavedWidgetConfig(p.id)).toBeNull();
  });
});
