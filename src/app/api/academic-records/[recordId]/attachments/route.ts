import { z } from "zod";
import { listAttachments, reserveAttachment } from "@/lib/data/attachments";
import { handleAttachmentRequest } from "@/lib/http/attachments";
import { recordRequestBody, RecordRequestError } from "@/lib/http/records";
import { attachmentIdSchema } from "@/schemas/attachment";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
type Context = { params: Promise<{ recordId: string }> };
export async function GET(request: Request, context: Context) {
  return handleAttachmentRequest(async () => {
    const params = new URL(request.url).searchParams;
    const query = z
      .object({ cursor: attachmentIdSchema.optional() })
      .strict()
      .parse(Object.fromEntries(params));
    if ([...params.keys()].some((key) => params.getAll(key).length > 1))
      throw new RecordRequestError(
        400,
        "Repeated query parameters are not allowed.",
      );
    return listAttachments((await context.params).recordId, query.cursor);
  });
}
export async function POST(request: Request, context: Context) {
  return handleAttachmentRequest(
    async () =>
      reserveAttachment(
        (await context.params).recordId,
        await recordRequestBody(request),
      ),
    201,
  );
}
