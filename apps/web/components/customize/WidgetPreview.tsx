"use client";

// A live picture of the widget (project.md §6.8 Preview): the button in its
// corner and the open panel. Mirrors apps/widget/src/styles.ts and
// components/embed/ChatPanel.tsx, scaled into a frame. Not interactive, and
// every string renders as text (§9 XSS).
import { APP_NAME, type WidgetConfig } from "@askwell/shared";
import { useEffect, useState, type CSSProperties } from "react";
import { Button, cx } from "../ui";
import { textColorFor } from "./config";

/** Same gaps as the real widget: 20px from the edge, 72px above the button. */
const EDGE = 20;
const BUTTON_SPACE = 56 + 16;

const SAMPLE = [
  { role: "visitor", text: "Do you ship to Canada?" },
  {
    role: "bot",
    text: "Yes! Orders to Canada arrive in 3 to 5 business days.",
  },
] as const;

/** The panel's style while hidden, per animation. Shown = no transform. */
function hiddenTransform(config: WidgetConfig): string {
  const v = config.position.startsWith("top") ? "top" : "bottom";
  if (config.animation === "slide") {
    return `translateY(${v === "bottom" ? 24 : -24}px)`;
  }
  if (config.animation === "scale") return "scale(0.9)";
  return "none";
}

export function WidgetPreview({ config }: { config: WidgetConfig }) {
  const [v, h] = config.position.split("-") as [
    "top" | "bottom",
    "left" | "right",
  ];
  const fg = textColorFor(config.buttonColor);

  // Replays the open animation when it or the corner changes, or on request.
  const [replays, setReplays] = useState(0);

  const buttonStyle: CSSProperties = {
    [v]: EDGE,
    [h]: EDGE,
    background: config.buttonColor,
    color: fg,
  };

  return (
    <div className="flex flex-col gap-3">
      <div
        data-testid="widget-preview"
        data-position={config.position}
        data-animation={config.animation}
        className="relative h-[470px] w-full overflow-hidden rounded-lg border border-line bg-subtle"
      >
        {/* A faint page behind the widget. */}
        <div aria-hidden="true" className="flex flex-col gap-2 p-5 opacity-60">
          <div className="h-3 w-1/3 rounded-full bg-line" />
          <div className="h-3 w-2/3 rounded-full bg-line" />
          <div className="h-3 w-1/2 rounded-full bg-line" />
        </div>

        <PreviewPanel
          // A new key mounts a new panel, which plays the open animation.
          key={`${config.animation}|${config.position}|${replays}`}
          config={config}
        />

        <span
          data-testid="preview-button"
          data-color={config.buttonColor}
          data-text-color={fg}
          style={buttonStyle}
          className="absolute inline-flex h-14 max-w-[calc(100%-40px)] items-center gap-2 rounded-full border border-white/20 px-5 text-[15px] font-semibold shadow-lg"
        >
          <ChatIcon />
          <span className="truncate">{config.label}</span>
        </span>
      </div>
      <Button
        variant="secondary"
        size="sm"
        className="self-start"
        onClick={() => setReplays((n) => n + 1)}
      >
        Replay animation
      </Button>
    </div>
  );
}

/** The open panel. Mounts hidden, then opens with the chosen animation. */
function PreviewPanel({ config }: { config: WidgetConfig }) {
  const [v, h] = config.position.split("-") as [
    "top" | "bottom",
    "left" | "right",
  ];
  const [shown, setShown] = useState(false);
  useEffect(() => {
    const id = window.setTimeout(() => setShown(true), 120);
    return () => window.clearTimeout(id);
  }, []);

  const panelStyle: CSSProperties = {
    [v]: EDGE + BUTTON_SPACE,
    [h]: EDGE,
    opacity: shown ? 1 : 0,
    transform: shown ? "none" : hiddenTransform(config),
    transformOrigin: `${v} ${h}`,
  };

  return (
    <div
      data-testid="preview-panel"
      style={panelStyle}
      className={cx(
        "surface-light absolute flex h-[340px] w-[calc(100%-40px)] max-w-[380px] flex-col overflow-hidden rounded-2xl bg-bg/85 text-fg shadow-xl backdrop-blur-glass",
        "transition-[opacity,transform] duration-200 ease-out motion-reduce:transition-none",
      )}
    >
      <div className="flex h-12 shrink-0 items-center border-b border-glass-line bg-glass px-4">
        <p
          data-testid="preview-header"
          className="min-w-0 flex-1 truncate text-sm font-semibold"
        >
          {config.headerText}
        </p>
      </div>
      <ul className="flex min-h-0 flex-1 flex-col gap-2 overflow-hidden px-4 py-3">
        {SAMPLE.map((m) => (
          <li
            key={m.text}
            className={cx(
              "flex",
              m.role === "visitor" ? "justify-end" : "justify-start",
            )}
          >
            <p
              className={cx(
                "max-w-[85%] rounded-lg px-3 py-2 text-xs leading-relaxed break-words",
                m.role === "visitor"
                  ? "rounded-br-sm bg-accent text-accent-fg"
                  : "glass rounded-bl-sm",
              )}
            >
              {m.text}
            </p>
          </li>
        ))}
      </ul>
      <div className="shrink-0 border-t border-line px-3 pt-2 pb-1.5">
        <div className="flex items-center gap-2">
          <span className="flex h-9 min-w-0 flex-1 items-center rounded-full border border-line bg-glass px-3 text-xs text-muted">
            Type your message
          </span>
          <span className="inline-flex size-9 shrink-0 items-center justify-center rounded-full bg-accent text-accent-fg">
            <SendIcon />
          </span>
        </div>
        <div className="mt-1 flex min-h-4 justify-end px-1 text-[10px] text-muted">
          {config.showBadge && (
            <span data-testid="preview-badge">
              Powered by <span className="font-semibold">{APP_NAME}</span>
            </span>
          )}
        </div>
      </div>
    </div>
  );
}

function ChatIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      className="size-5 flex-none"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z" />
    </svg>
  );
}

function SendIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      className="size-4"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M5 12h14M13 6l6 6-6 6" />
    </svg>
  );
}
