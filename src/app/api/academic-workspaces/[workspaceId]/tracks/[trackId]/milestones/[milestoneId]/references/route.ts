import { resolveMilestoneReferences } from "@/lib/data/academic-tracks";
import { handleRecordRequest } from "@/lib/http/records";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
type Context = {
  params: Promise<{
    workspaceId: string;
    trackId: string;
    milestoneId: string;
  }>;
};
export async function GET(_request: Request, context: Context) {
  return handleRecordRequest(async () => {
    const { workspaceId, trackId, milestoneId } = await context.params;
    return resolveMilestoneReferences(workspaceId, trackId, milestoneId);
  });
}
