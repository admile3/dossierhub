import {
  createAcademicWorkspace,
  listAcademicWorkspaces,
} from "@/lib/data/academic-workspaces";
import { handleWorkspaceRequest } from "@/lib/http/workspaces";
import { recordRequestBody, RecordRequestError } from "@/lib/http/records";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export async function GET(request: Request) {
  return handleWorkspaceRequest(async () => {
    const params = new URL(request.url).searchParams;
    if ([...params.keys()].some((key) => params.getAll(key).length > 1))
      throw new RecordRequestError(
        400,
        "Repeated query parameters are not allowed.",
      );
    return listAcademicWorkspaces(Object.fromEntries(params));
  });
}
export async function POST(request: Request) {
  return handleWorkspaceRequest(
    async () => createAcademicWorkspace(await recordRequestBody(request)),
    201,
  );
}
