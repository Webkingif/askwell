// Which config fields a plan may save (project.md §5, §6.8). Pure: no server
// imports, so it's easy to test. PLAN_LIMITS stays the only source of what a
// plan allows; nothing here names a plan.
import {
  PLAN_LIMITS,
  type Plan,
  type UpdateWidgetConfigRequest,
  type WidgetConfig,
} from "@askwell/shared";

type Field = keyof WidgetConfig;

/** Whether `plan` may save `value` in `field`. */
function allowed<F extends Field>(
  plan: Plan,
  field: F,
  value: WidgetConfig[F],
): boolean {
  const limits = PLAN_LIMITS[plan];
  switch (field) {
    case "buttonColor":
      return limits.customColor;
    case "position":
      return limits.anyPosition;
    case "label":
      return limits.customLabel;
    case "animation":
      return (limits.animationsAllowed as readonly string[]).includes(
        value as string,
      );
    case "headerText":
      return limits.customHeader;
    case "showBadge":
      // Showing the badge is always allowed; hiding it needs the plan.
      return value === true || limits.badgeHidden;
    default:
      return false;
  }
}

/**
 * The sent fields `plan` may not save, in the order sent. Empty = all allowed.
 * An unknown field is never allowed (the zod schema already strips them).
 */
export function disallowedConfigFields(
  plan: Plan,
  update: UpdateWidgetConfigRequest,
): Field[] {
  return (Object.keys(update) as Field[]).filter(
    (field) =>
      update[field] !== undefined &&
      !allowed(plan, field, update[field] as WidgetConfig[typeof field]),
  );
}
