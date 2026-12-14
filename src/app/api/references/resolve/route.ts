import { resolveItemReference } from "@/lib/data/references";
import { itemReferenceSchema } from "@/schemas/reference";
import { handleAttachmentRequest } from "@/lib/http/attachments";
import { recordRequestBody, RecordRequestError } from "@/lib/http/records";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export async function POST(request: Request) {
  return handleAttachmentRequest(async () => {
    const ref = itemReferenceSchema.safeParse(await recordRequestBody(request));
    if (!ref.success)
      throw new RecordRequestError(400, "Invalid item reference.");
    return resolveItemReference(ref.data);
  });
}
