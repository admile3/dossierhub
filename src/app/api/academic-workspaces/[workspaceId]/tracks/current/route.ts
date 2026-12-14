import { readWorkspaceAcademicTrack } from "@/lib/data/academic-tracks";
import { handleRecordRequest } from "@/lib/http/records";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export async function GET(
  _request: Request,
  context: { params: Promise<{ workspaceId: string }> },
) {
  return handleRecordRequest(async () =>
    readWorkspaceAcademicTrack((await context.params).workspaceId),
  );
}
