import "server-only";
import {
  widgetConfigSchema,
  type UpdateWidgetConfigRequest,
  type WidgetConfig,
} from "@askwell/shared";
import type { Tables, TablesUpdate } from "@askwell/db";
import { ensureAccount } from "../accounts";
import { ProjectApiError, getOwnedProject } from "../projects";
import { createOwnerClient } from "../supabase/owner";
import { createServiceClient } from "../supabase/service";
import { disallowedConfigFields } from "./plan-check";

// A project's saved widget config, for its owner (project.md §6.8, §8 Owner).
//
// - Reads use the owner client, so RLS scopes them to the owner's projects (§9
//   "Tenant leak"). They return the saved config, not the plan-applied one:
//   the Customize page shows what the owner chose.
// - Saves use the service client (owners can't write widget_configs, §7), only
//   after getOwnedProject has checked ownership and ensureAccount has read the
//   plan on the server (§9 "Plan bypass").

const COLUMNS =
  "button_color, position, label, animation, header_text, show_badge";

type ConfigRow = Pick<
  Tables<"widget_configs">,
  | "button_color"
  | "position"
  | "label"
  | "animation"
  | "header_text"
  | "show_badge"
>;

/** A Supabase error, as an Error that never carries ids or keys in its message. */
function dbError(what: string, error: { code?: string }): Error {
  return new Error(`customize: ${what} failed (${error.code || "no code"})`, {
    cause: error,
  });
}

/** The row as a WidgetConfig. Throws if the row holds something invalid. */
export function toWidgetConfig(row: ConfigRow): WidgetConfig {
  const parsed = widgetConfigSchema.safeParse({
    buttonColor: row.button_color,
    position: row.position,
    label: row.label,
    animation: row.animation,
    headerText: row.header_text,
    showBadge: row.show_badge,
  });
  if (!parsed.success) throw new Error("customize: saved config is invalid");
  return parsed.data;
}

/** Only the sent fields, as columns. */
export function toConfigUpdate(
  update: UpdateWidgetConfigRequest,
): TablesUpdate<"widget_configs"> {
  const row: TablesUpdate<"widget_configs"> = {};
  if (update.buttonColor !== undefined) row.button_color = update.buttonColor;
  if (update.position !== undefined) row.position = update.position;
  if (update.label !== undefined) row.label = update.label;
  if (update.animation !== undefined) row.animation = update.animation;
  if (update.headerText !== undefined) row.header_text = update.headerText;
  if (update.showBadge !== undefined) row.show_badge = update.showBadge;
  return row;
}

/**
 * The saved config of one of the owner's projects, or null when RLS hides it
 * (not theirs, or missing). For the Customize page.
 */
export async function getSavedWidgetConfig(
  projectId: string,
): Promise<WidgetConfig | null> {
  const { data, error } = await createOwnerClient()
    .from("widget_configs")
    .select(COLUMNS)
    .eq("project_id", projectId)
    .maybeSingle();
  if (error) throw dbError("read", error);
  return data ? toWidgetConfig(data) : null;
}

/**
 * Saves the sent fields of one of the owner's projects' config and returns the
 * full saved config. `update` is already validated.
 *
 * Throws ProjectApiError: not_found (not theirs), plan_required (a field the
 * plan may not save; nothing is written). NotSignedInError with no session.
 */
export async function updateWidgetConfig(
  projectId: string,
  update: UpdateWidgetConfigRequest,
): Promise<WidgetConfig> {
  const project = await getOwnedProject(projectId);
  if (!project) throw new ProjectApiError("not_found", "Project not found.");

  // The plan comes from the accounts row, never the request.
  const { plan } = await ensureAccount();
  if (disallowedConfigFields(plan, update).length > 0) {
    throw new ProjectApiError(
      "plan_required",
      "Customizing the widget is a Pro feature. Upgrade to Pro to save these changes.",
    );
  }

  const { data, error } = await createServiceClient()
    .from("widget_configs")
    .update(toConfigUpdate(update))
    .eq("project_id", project.id)
    .select(COLUMNS)
    .maybeSingle();
  if (error) throw dbError("save", error);
  // create_project makes the row; if it's ever missing, say so plainly.
  if (!data) throw new Error("customize: no widget_configs row to update");
  return toWidgetConfig(data);
}
