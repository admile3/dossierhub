import {
  readAcademicTrack,
  changeAcademicTrack,
} from "@/lib/data/academic-tracks";
import { handleRecordRequest, recordRequestBody } from "@/lib/http/records";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
type Context = { params: Promise<{ workspaceId: string; trackId: string }> };
export async function GET(_request: Request, context: Context) {
  return handleRecordRequest(async () => {
    const { workspaceId, trackId } = await context.params;
    return readAcademicTrack(workspaceId, trackId);
  });
}
export async function PATCH(request: Request, context: Context) {
  return handleRecordRequest(async () => {
    const { workspaceId, trackId } = await context.params;
    return changeAcademicTrack(
      workspaceId,
      trackId,
      await recordRequestBody(request),
    );
  });
}
