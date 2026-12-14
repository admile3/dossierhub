import {
  readAttachmentReference,
  removeAttachment,
  renameAttachment,
} from "@/lib/data/attachments";
import { handleAttachmentRequest } from "@/lib/http/attachments";
import { recordRequestBody, RecordRequestError } from "@/lib/http/records";
import { AttachmentError } from "@/lib/files/validate";
import { isSameOrigin } from "@/lib/auth/origin";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;
type Context = { params: Promise<{ recordId: string; attachmentId: string }> };
export async function GET(_request: Request, context: Context) {
  return handleAttachmentRequest(async () => {
    const { recordId, attachmentId } = await context.params;
    const { attachment } = await readAttachmentReference(
      recordId,
      attachmentId,
    );
    if (!attachment) throw new AttachmentError(404, "Attachment unavailable.");
    return attachment;
  });
}
export async function PATCH(request: Request, context: Context) {
  return handleAttachmentRequest(async () => {
    const { recordId, attachmentId } = await context.params;
    return renameAttachment(
      recordId,
      attachmentId,
      await recordRequestBody(request),
    );
  });
}
export async function DELETE(request: Request, context: Context) {
  return handleAttachmentRequest(async () => {
    if (!isSameOrigin(request))
      throw new RecordRequestError(403, "Request origin is not allowed.");
    const { recordId, attachmentId } = await context.params;
    return removeAttachment(recordId, attachmentId);
  });
}
