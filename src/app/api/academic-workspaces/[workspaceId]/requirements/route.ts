import { createRequirement, listRequirements } from "@/lib/data/requirements";
import {
  handleRecordRequest,
  recordRequestBody,
  RecordRequestError,
} from "@/lib/http/records";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
type Context = { params: Promise<{ workspaceId: string }> };
export async function GET(request: Request, context: Context) {
  return handleRecordRequest(async () => {
    const params = new URL(request.url).searchParams;
    if ([...params.keys()].some((key) => params.getAll(key).length > 1))
      throw new RecordRequestError(400, "Repeated parameters are not allowed.");
    return listRequirements(
      (await context.params).workspaceId,
      Object.fromEntries(params),
    );
  });
}
export async function POST(request: Request, context: Context) {
  return handleRecordRequest(
    async () =>
      createRequirement(
        (await context.params).workspaceId,
        await recordRequestBody(request),
      ),
    201,
  );
}
