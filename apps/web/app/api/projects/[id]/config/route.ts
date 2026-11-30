// PATCH /api/projects/:id/config: save the widget config (project.md §6.8, §8).
// Owner route: same-origin only, so no CORS headers. Pro only: on Free a save
// that changes a locked field gets 402 plan_required and writes nothing.
import { auth } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";
import {
  idParamsSchema,
  updateWidgetConfigRequestSchema,
  type UpdateWidgetConfigResponse,
} from "@askwell/shared";
import { updateWidgetConfig } from "../../../../../lib/customize";
import { errorResponse, toErrorResponse } from "../../../../../lib/projects";

export async function PATCH(
  request: Request,
  ctx: RouteContext<"/api/projects/[id]/config">,
) {
  const { userId } = await auth();
  if (!userId) return errorResponse("unauthorized", "Sign in to continue.");

  const params = idParamsSchema.safeParse(await ctx.params);
  if (!params.success) {
    return errorResponse("invalid_request", "Not a valid project id.");
  }

  const json: unknown = await request.json().catch(() => undefined);
  const input = updateWidgetConfigRequestSchema.safeParse(json);
  if (!input.success) {
    return errorResponse(
      "invalid_request",
      input.error.issues[0]?.message ?? "Not a valid widget config.",
    );
  }

  try {
    const body: UpdateWidgetConfigResponse = {
      config: await updateWidgetConfig(params.data.id, input.data),
    };
    return NextResponse.json(body);
  } catch (err) {
    return toErrorResponse(err);
  }
}
