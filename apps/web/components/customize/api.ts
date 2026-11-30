// Client call to PATCH /api/projects/:id/config. The server decides the plan
// and every check; this passes on what it says.
import {
  apiErrorSchema,
  type UpdateWidgetConfigRequest,
  type UpdateWidgetConfigResponse,
} from "@askwell/shared";
import type { ApiResult } from "../projects";

export type { ApiResult };

export async function saveWidgetConfig(
  projectId: string,
  update: UpdateWidgetConfigRequest,
): Promise<ApiResult<UpdateWidgetConfigResponse>> {
  let res: Response;
  try {
    res = await fetch(`/api/projects/${encodeURIComponent(projectId)}/config`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(update),
    });
  } catch {
    return {
      ok: false,
      code: "network_error",
      message:
        "We couldn't reach the server. Check your connection and try again.",
    };
  }
  const json: unknown = await res.json().catch(() => undefined);
  if (res.ok) return { ok: true, data: json as UpdateWidgetConfigResponse };
  const parsed = apiErrorSchema.safeParse(json);
  return parsed.success
    ? { ok: false, ...parsed.data.error }
    : {
        ok: false,
        code: "internal_error",
        message: "Something went wrong. Try again.",
      };
}
