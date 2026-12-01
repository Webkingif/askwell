// Pure helpers for the Customize form (project.md §6.8). No React, no server.
import {
  MAX_WIDGET_HEADER_LENGTH,
  MAX_WIDGET_LABEL_LENGTH,
  PLAN_LIMITS,
  widgetConfigSchema,
  type Plan,
  type UpdateWidgetConfigRequest,
  type WidgetAnimation,
  type WidgetConfig,
  type WidgetPosition,
} from "@askwell/shared";

export type ConfigField = keyof WidgetConfig;
export type FieldErrors = Partial<Record<ConfigField, string>>;

/**
 * Whether the plan may customize the widget at all, read from PLAN_LIMITS.
 * The form is a hint only: the server decides every save (§9 Plan bypass).
 */
export function planCanCustomize(plan: Plan): boolean {
  const l = PLAN_LIMITS[plan];
  return (
    l.customColor ||
    l.anyPosition ||
    l.customLabel ||
    l.customHeader ||
    l.badgeHidden ||
    l.animationsAllowed.length > 1
  );
}

const MESSAGES: Record<ConfigField, string> = {
  buttonColor: "Use a 6-digit hex color, like #1a2b3c.",
  position: "Pick a corner.",
  label: `Use 1 to ${MAX_WIDGET_LABEL_LENGTH} characters.`,
  animation: "Pick an animation.",
  headerText: `Use 1 to ${MAX_WIDGET_HEADER_LENGTH} characters.`,
  showBadge: "Choose whether to show the badge.",
};

/** One message per invalid field, from the shared schema. Empty = valid. */
export function fieldErrors(config: WidgetConfig): FieldErrors {
  const parsed = widgetConfigSchema.safeParse(config);
  if (parsed.success) return {};
  const errors: FieldErrors = {};
  for (const issue of parsed.error.issues) {
    const field = issue.path[0] as ConfigField | undefined;
    if (field && field in MESSAGES) errors[field] = MESSAGES[field];
  }
  return errors;
}

/** Only the fields of `draft` that differ from `saved`. */
export function changedFields(
  saved: WidgetConfig,
  draft: WidgetConfig,
): UpdateWidgetConfigRequest {
  const out: Record<string, unknown> = {};
  for (const key of Object.keys(draft) as ConfigField[]) {
    if (draft[key] !== saved[key]) out[key] = draft[key];
  }
  return out as UpdateWidgetConfigRequest;
}

/**
 * Black or white text, whichever reads better on `hex`. Same rule as the
 * widget (apps/widget/src/config.ts), so the preview matches it.
 */
export function textColorFor(hex: string): "#000000" | "#ffffff" {
  const n = parseInt(hex.slice(1), 16);
  const lin = (v: number) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  const l =
    0.2126 * lin((n >> 16) & 255) +
    0.7152 * lin((n >> 8) & 255) +
    0.0722 * lin(n & 255);
  return l > 0.179 ? "#000000" : "#ffffff";
}

export const HEX_COLOR = /^#[0-9a-fA-F]{6}$/;

export const POSITION_LABELS: Record<WidgetPosition, string> = {
  "top-left": "Top left",
  "top-right": "Top right",
  "bottom-left": "Bottom left",
  "bottom-right": "Bottom right",
};

export const ANIMATION_LABELS: Record<WidgetAnimation, string> = {
  fade: "Fade",
  slide: "Slide",
  scale: "Scale",
};
