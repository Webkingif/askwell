"use client";

import { useEffect } from "react";

/** Served by this app (apps/web/public, built from apps/widget). */
export const LANDING_WIDGET_SRC = "/widget.js";
/** The loader's host element and its "already booted" flag (apps/widget). */
const HOST_TAG = "askwell-widget";
const BOOTED = Symbol.for("askwell.widget");

/**
 * Loads the app's own widget, exactly as a customer would (project.md §6.1).
 * The script is added on mount and everything it added is removed on unmount,
 * so a client navigation away from the landing page leaves no chat button
 * behind, and coming back boots a fresh one.
 */
export function LandingWidget({ widgetKey }: { widgetKey: string }) {
  useEffect(() => {
    const script = document.createElement("script");
    script.src = LANDING_WIDGET_SRC;
    script.async = true;
    script.dataset.key = widgetKey;
    document.body.appendChild(script);
    return () => {
      script.remove();
      for (const host of document.querySelectorAll(HOST_TAG)) host.remove();
      delete (window as Window & { [BOOTED]?: true })[BOOTED];
    };
  }, [widgetKey]);
  return null;
}
