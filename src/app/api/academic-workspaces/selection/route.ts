import { selectAcademicWorkspace } from "@/lib/data/academic-workspaces";
import { handleWorkspaceRequest } from "@/lib/http/workspaces";
import { recordRequestBody } from "@/lib/http/records";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export async function PATCH(request: Request) {
  return handleWorkspaceRequest(async () =>
    selectAcademicWorkspace(await recordRequestBody(request)),
  );
}
