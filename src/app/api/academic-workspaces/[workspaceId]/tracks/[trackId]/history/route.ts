import { listAcademicTrackHistory } from "@/lib/data/academic-tracks";
import { handleRecordRequest, RecordRequestError } from "@/lib/http/records";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
type Context = { params: Promise<{ workspaceId: string; trackId: string }> };
export async function GET(request: Request, context: Context) {
  return handleRecordRequest(async () => {
    const params = new URL(request.url).searchParams;
    if ([...params.keys()].some((key) => params.getAll(key).length > 1))
      throw new RecordRequestError(400, "Repeated parameters are not allowed.");
    const { workspaceId, trackId } = await context.params;
    return listAcademicTrackHistory(
      workspaceId,
      trackId,
      Object.fromEntries(params),
    );
  });
}
