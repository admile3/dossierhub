import { finalizeAttachment } from "@/lib/data/attachments";
import { handleAttachmentRequest } from "@/lib/http/attachments";
import { RecordRequestError } from "@/lib/http/records";
import { isSameOrigin } from "@/lib/auth/origin";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;
type Context = { params: Promise<{ recordId: string; attachmentId: string }> };
export async function POST(request: Request, context: Context) {
  return handleAttachmentRequest(async () => {
    if (!isSameOrigin(request))
      throw new RecordRequestError(403, "Request origin is not allowed.");
    const { recordId, attachmentId } = await context.params;
    return finalizeAttachment(recordId, attachmentId);
  });
}
