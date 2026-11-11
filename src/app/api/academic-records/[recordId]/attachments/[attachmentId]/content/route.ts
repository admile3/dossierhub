import { NextResponse } from "next/server";
import { RecordRequestError } from "@/lib/http/records";
import { z } from "zod";
import { attachmentDownload } from "@/lib/data/attachments";
import { handleAttachmentRequest } from "@/lib/http/attachments";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
type Context = { params: Promise<{ recordId: string; attachmentId: string }> };
export async function GET(request: Request, context: Context) {
  return handleAttachmentRequest(async () => {
    const params = new URL(request.url).searchParams;
    if ([...params.keys()].some((key) => params.getAll(key).length > 1))
      throw new RecordRequestError(
        400,
        "Repeated query parameters are not allowed.",
      );
    const query = z
      .object({ mode: z.enum(["view", "download"]).default("download") })
      .strict()
      .parse(Object.fromEntries(params));
    const { recordId, attachmentId } = await context.params;
    const url = await attachmentDownload(recordId, attachmentId, query.mode);
    const response = NextResponse.redirect(url, 303);
    response.headers.set("Cache-Control", "no-store");
    response.headers.set("Referrer-Policy", "no-referrer");
    return response;
  });
}
