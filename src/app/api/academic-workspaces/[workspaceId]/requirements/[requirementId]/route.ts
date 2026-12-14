import { readRequirement, changeRequirement } from "@/lib/data/requirements";
import { handleRecordRequest, recordRequestBody } from "@/lib/http/records";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
type Context = {
  params: Promise<{ workspaceId: string; requirementId: string }>;
};
export async function GET(_request: Request, context: Context) {
  return handleRecordRequest(async () => {
    const { workspaceId, requirementId } = await context.params;
    return readRequirement(workspaceId, requirementId);
  });
}
export async function PATCH(request: Request, context: Context) {
  return handleRecordRequest(async () => {
    const { workspaceId, requirementId } = await context.params;
    return changeRequirement(
      workspaceId,
      requirementId,
      await recordRequestBody(request),
    );
  });
}
