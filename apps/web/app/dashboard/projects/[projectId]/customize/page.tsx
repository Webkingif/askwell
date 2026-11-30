import type { Metadata } from "next";
import { Suspense } from "react";
import { connection } from "next/server";
import { idSchema } from "@askwell/shared";
import { CustomizeForm } from "../../../../../components/customize";
import {
  ErrorState,
  GlassPanel,
  LoadingState,
} from "../../../../../components/ui";
import { ensureAccount } from "../../../../../lib/accounts";
import { DASHBOARD_PATH } from "../../../../../lib/auth/routes";
import { getSavedWidgetConfig } from "../../../../../lib/customize";

export const metadata: Metadata = { title: "Customize" };

const backLink = (
  <a
    href={DASHBOARD_PATH}
    className="focus-ring glass inline-flex h-10 items-center rounded-md px-4 text-sm font-medium text-fg hover:bg-subtle"
  >
    Back to projects
  </a>
);

async function Customize({
  params,
}: {
  params: PageProps<"/dashboard/projects/[projectId]/customize">["params"];
}) {
  // Owner data belongs to a real request, never a prerender.
  await connection();
  const { projectId } = await params;
  if (!idSchema.safeParse(projectId).success) return <NotFound />;

  let data;
  try {
    // Owner client: RLS hides other owners' configs, so they read as null.
    // The plan is read on the server, never from the client (project.md §9).
    const [saved, account] = await Promise.all([
      getSavedWidgetConfig(projectId),
      ensureAccount(),
    ]);
    if (saved) data = { saved, plan: account.plan };
  } catch (error) {
    console.error(error);
    return (
      <GlassPanel padding="lg">
        <ErrorState
          title="We couldn't load your widget settings"
          message="Something went wrong on our side. Try again in a moment."
          action={backLink}
        />
      </GlassPanel>
    );
  }

  if (!data) return <NotFound />;
  return (
    <CustomizeForm projectId={projectId} saved={data.saved} plan={data.plan} />
  );
}

function NotFound() {
  return (
    <GlassPanel padding="lg">
      <ErrorState
        title="Project not found"
        message="It may have been deleted, or it belongs to another account."
        action={backLink}
      />
    </GlassPanel>
  );
}

export default function CustomizePage({
  params,
}: PageProps<"/dashboard/projects/[projectId]/customize">) {
  return (
    <Suspense
      fallback={
        <GlassPanel padding="lg">
          <LoadingState title="Loading your widget settings" />
        </GlassPanel>
      }
    >
      <Customize params={params} />
    </Suspense>
  );
}
