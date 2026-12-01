"use client";

// The Customize tab (project.md §6.8). Pro edits every field and sees the
// preview change as they type; Save sends only the changed fields. Free sees
// the form locked, an upgrade prompt and what its visitors get. The server
// still decides every save (§9 Plan bypass): a 402 shows the upgrade prompt.
import Link from "next/link";
import {
  APP_NAME,
  MAX_WIDGET_HEADER_LENGTH,
  MAX_WIDGET_LABEL_LENGTH,
  WIDGET_ANIMATIONS,
  WIDGET_POSITIONS,
  applyPlanToConfig,
  type Plan,
  type WidgetConfig,
} from "@askwell/shared";
import { useId, useMemo, useState, type FormEvent } from "react";
// plan-check, not lib/customize/index: the index pulls in server-only code.
// The lock is a hint only: the server decides every save (§9 Plan bypass).
import { canCustomize } from "../../lib/customize/plan-check";
import { BILLING_PATH } from "../dashboard/nav";
import { Button, GlassPanel, Input, cx } from "../ui";
import { saveWidgetConfig } from "./api";
import {
  ANIMATION_LABELS,
  HEX_COLOR,
  POSITION_LABELS,
  changedFields,
  fieldErrors,
} from "./config";
import { WidgetPreview } from "./WidgetPreview";

type SaveState =
  | { kind: "idle" }
  | { kind: "saving" }
  | { kind: "saved" }
  | { kind: "error"; message: string };

export const RELOAD_NOTE =
  "Changes show on your site the next time the page loads.";

export function CustomizeForm({
  projectId,
  saved: initialSaved,
  plan,
}: {
  projectId: string;
  /** The saved config, not plan-applied. */
  saved: WidgetConfig;
  plan: Plan;
}) {
  const [locked, setLocked] = useState(!canCustomize(plan));
  // A locked form shows what visitors get on this plan.
  const [saved, setSaved] = useState<WidgetConfig>(() =>
    locked ? applyPlanToConfig(initialSaved, plan) : initialSaved,
  );
  const [draft, setDraft] = useState<WidgetConfig>(saved);
  const [save, setSave] = useState<SaveState>({ kind: "idle" });
  // The hex field holds what's typed, even mid-edit ("#ff").
  const [hex, setHex] = useState(saved.buttonColor);

  const errors = useMemo(() => fieldErrors(draft), [draft]);
  const changes = useMemo(() => changedFields(saved, draft), [saved, draft]);
  const dirty = Object.keys(changes).length > 0;
  // Mid-edit hex ("#ff") isn't a color yet: the picker and the preview keep
  // the saved one until it is.
  const shownColor = HEX_COLOR.test(draft.buttonColor)
    ? draft.buttonColor.toLowerCase()
    : saved.buttonColor.toLowerCase();
  const valid = Object.keys(errors).length === 0;

  function set<K extends keyof WidgetConfig>(key: K, value: WidgetConfig[K]) {
    setDraft((d) => ({ ...d, [key]: value }));
    if (save.kind !== "saving") setSave({ kind: "idle" });
  }

  function onHex(value: string) {
    setHex(value);
    set("buttonColor", value.trim());
  }

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (locked || !dirty || !valid || save.kind === "saving") return;
    setSave({ kind: "saving" });
    const result = await saveWidgetConfig(projectId, changes);
    if (result.ok) {
      setSaved(result.data.config);
      setDraft(result.data.config);
      setHex(result.data.config.buttonColor);
      setSave({ kind: "saved" });
      return;
    }
    if (result.code === "plan_required") {
      setLocked(true);
      setSave({ kind: "idle" });
      return;
    }
    setSave({ kind: "error", message: result.message });
  }

  const ids = {
    color: useId(),
    position: useId(),
    animation: useId(),
    badge: useId(),
  };

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <GlassPanel padding="lg" as="section" aria-labelledby="customize-heading">
        <form
          onSubmit={onSubmit}
          aria-labelledby="customize-heading"
          className="flex flex-col gap-5"
          noValidate
        >
          <div className="flex flex-col gap-1">
            <h2
              id="customize-heading"
              className="text-base font-semibold text-fg"
            >
              Widget
            </h2>
            <p className="text-sm text-muted">
              How the chat button and panel look on your site.
            </p>
          </div>

          {locked && <UpgradePrompt />}

          <fieldset disabled={locked} className="flex min-w-0 flex-col gap-5">
            <div className="flex flex-col gap-1.5">
              <label
                htmlFor={ids.color}
                className="text-sm font-medium text-fg"
              >
                Button color
              </label>
              <div className="flex items-start gap-2">
                <input
                  id={ids.color}
                  type="color"
                  value={shownColor}
                  onChange={(e) => onHex(e.target.value)}
                  disabled={locked}
                  className="focus-ring h-10 w-12 shrink-0 cursor-pointer rounded-md border border-line bg-glass p-1 disabled:cursor-not-allowed disabled:opacity-50"
                />
                <Input
                  label="Hex color"
                  hideLabel
                  value={hex}
                  onChange={(e) => onHex(e.target.value)}
                  disabled={locked}
                  maxLength={7}
                  spellCheck={false}
                  autoComplete="off"
                  placeholder="#000000"
                  error={errors.buttonColor}
                />
              </div>
            </div>

            <Choice
              id={ids.position}
              legend="Position"
              name="position"
              options={WIDGET_POSITIONS.map((p) => ({
                value: p,
                label: POSITION_LABELS[p],
              }))}
              value={draft.position}
              onChange={(v) => set("position", v)}
              disabled={locked}
              columns={2}
            />

            <Input
              label="Button label"
              value={draft.label}
              onChange={(e) => set("label", e.target.value)}
              disabled={locked}
              maxLength={MAX_WIDGET_LABEL_LENGTH}
              autoComplete="off"
              hint={`${draft.label.length} / ${MAX_WIDGET_LABEL_LENGTH} characters`}
              error={errors.label}
            />

            <Choice
              id={ids.animation}
              legend="Animation"
              name="animation"
              options={WIDGET_ANIMATIONS.map((a) => ({
                value: a,
                label: ANIMATION_LABELS[a],
              }))}
              value={draft.animation}
              onChange={(v) => set("animation", v)}
              disabled={locked}
              columns={3}
            />

            <Input
              label="Header text"
              value={draft.headerText}
              onChange={(e) => set("headerText", e.target.value)}
              disabled={locked}
              maxLength={MAX_WIDGET_HEADER_LENGTH}
              autoComplete="off"
              hint={`${draft.headerText.length} / ${MAX_WIDGET_HEADER_LENGTH} characters`}
              error={errors.headerText}
            />

            <label
              htmlFor={ids.badge}
              className="flex cursor-pointer items-center gap-3 text-sm text-fg has-[:disabled]:cursor-not-allowed has-[:disabled]:opacity-50"
            >
              <input
                id={ids.badge}
                type="checkbox"
                checked={draft.showBadge}
                onChange={(e) => set("showBadge", e.target.checked)}
                disabled={locked}
                className="focus-ring size-4 accent-accent"
              />
              <span>Show the &ldquo;Powered by {APP_NAME}&rdquo; badge</span>
            </label>
          </fieldset>

          {!locked && (
            <div className="flex flex-col gap-2">
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                <Button
                  type="submit"
                  loading={save.kind === "saving"}
                  disabled={!dirty || !valid}
                  className="w-full sm:w-auto"
                >
                  {save.kind === "saving" ? "Saving…" : "Save changes"}
                </Button>
                <SaveStatus save={save} />
              </div>
              <p className="text-xs text-muted">{RELOAD_NOTE}</p>
            </div>
          )}
        </form>
      </GlassPanel>

      <GlassPanel padding="lg" as="section" aria-labelledby="preview-heading">
        <div className="flex flex-col gap-3">
          <div className="flex flex-col gap-1">
            <h2
              id="preview-heading"
              className="text-base font-semibold text-fg"
            >
              Preview
            </h2>
            <p className="text-sm text-muted">
              {locked
                ? "What your visitors see now."
                : "Updates as you edit. Save to put it on your site."}
            </p>
          </div>
          <WidgetPreview config={{ ...draft, buttonColor: shownColor }} />
        </div>
      </GlassPanel>
    </div>
  );
}

function UpgradePrompt() {
  return (
    <div
      role="alert"
      className="glass flex flex-col gap-3 rounded-lg p-4 text-left sm:flex-row sm:items-center sm:justify-between"
    >
      <p className="text-sm text-fg">
        Customizing the widget is a Pro feature. Upgrade to change its color,
        corner, label, animation and header, and to hide the badge.
      </p>
      <Link
        href={BILLING_PATH}
        className="focus-ring inline-flex h-10 shrink-0 items-center justify-center rounded-md bg-accent px-4 text-sm font-medium text-accent-fg hover:opacity-90"
      >
        Upgrade to Pro
      </Link>
    </div>
  );
}

function SaveStatus({ save }: { save: SaveState }) {
  if (save.kind === "saved") {
    return (
      <p role="status" className="text-sm text-muted">
        Saved.
      </p>
    );
  }
  if (save.kind === "error") {
    return (
      <p role="alert" className="text-sm font-medium text-danger">
        {save.message}
      </p>
    );
  }
  return null;
}

function Choice<T extends string>({
  id,
  legend,
  name,
  options,
  value,
  onChange,
  columns,
  disabled,
}: {
  id: string;
  legend: string;
  name: string;
  options: { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
  columns: 2 | 3;
  disabled: boolean;
}) {
  return (
    <fieldset className="flex min-w-0 flex-col gap-1.5">
      <legend className="mb-1.5 text-sm font-medium text-fg">{legend}</legend>
      <div
        className={cx(
          "grid gap-2",
          columns === 2 ? "grid-cols-2" : "grid-cols-3",
        )}
      >
        {options.map((o) => {
          const inputId = `${id}-${o.value}`;
          return (
            <label
              key={o.value}
              htmlFor={inputId}
              className={cx(
                "flex h-10 min-w-0 cursor-pointer items-center justify-center rounded-md border px-2 text-sm transition-colors",
                "has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-fg",
                "has-[:disabled]:cursor-not-allowed has-[:disabled]:opacity-50",
                o.value === value
                  ? "border-fg bg-fg text-bg"
                  : "border-line bg-glass text-fg hover:border-muted",
              )}
            >
              <input
                id={inputId}
                type="radio"
                name={name}
                value={o.value}
                checked={o.value === value}
                onChange={() => onChange(o.value)}
                disabled={disabled}
                className="sr-only"
              />
              <span className="truncate">{o.label}</span>
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}
