import { Suspense } from "react";
import { connection } from "next/server";
import { APP_NAME, PUBLIC_KEY_PATTERN } from "@askwell/shared";
import { GlassPanel } from "../ui";
import { DemoMock } from "./DemoMock";
import { LandingWidget } from "./LandingWidget";
import { LandingSection } from "./Section";
import { Reveal } from "./Reveal";

/** Questions the landing bot can answer from docs/landing-knowledge.md. */
export const SAMPLE_QUESTIONS = [
  "How much is Pro?",
  "Which files can I upload?",
  "How do I add it to my site?",
] as const;

/**
 * The landing widget's public key, or null when it is unset or malformed.
 * Read from the environment on every call: per-environment config, never
 * inlined at build (project.md §11).
 */
export function landingWidgetKey(
  env: Record<string, string | undefined> = process.env,
): string | null {
  const key = env.LANDING_WIDGET_KEY?.trim() ?? "";
  return PUBLIC_KEY_PATTERN.test(key) ? key : null;
}

function LivePanel({ widgetKey }: { widgetKey: string }) {
  return (
    <Reveal className="relative mx-auto w-full max-w-md">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -inset-10 rounded-full bg-fg opacity-10 blur-3xl"
      />
      <GlassPanel strong padding="lg" className="relative" data-live-demo="">
        <p className="flex items-center gap-2 text-sm font-semibold">
          <span
            aria-hidden="true"
            className="size-2 rounded-full bg-fg motion-safe:animate-pulse-soft"
          />
          Live now
        </p>
        <p className="mt-3 text-base text-pretty text-muted">
          The chat button in the corner of this page is {APP_NAME}&apos;s own
          widget. It answers from a page about {APP_NAME}, the same way it would
          answer from yours. Open it and ask:
        </p>
        <ul className="mt-4 flex flex-wrap gap-2">
          {SAMPLE_QUESTIONS.map((q) => (
            <li
              key={q}
              className="rounded-full border border-line bg-subtle px-3 py-1 text-sm"
            >
              {q}
            </li>
          ))}
        </ul>
      </GlassPanel>
      <LandingWidget widgetKey={widgetKey} />
    </Reveal>
  );
}

/** Reads the key at request time; the rest of the page stays static. */
export async function DemoBody() {
  await connection();
  const key = landingWidgetKey();
  return key ? <LivePanel widgetKey={key} /> : <DemoMock />;
}

/** Live demo section: the real widget when LANDING_WIDGET_KEY is set, else the static mock. */
export function LiveDemo() {
  return (
    <LandingSection
      id="demo"
      eyebrow="Live demo"
      title="What your visitors see"
      intro="Answers come only from the info you add."
    >
      <Suspense fallback={<DemoMock />}>
        <DemoBody />
      </Suspense>
    </LandingSection>
  );
}
