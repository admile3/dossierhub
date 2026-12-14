import { changeRecordAssociation } from "@/lib/data/record-associations";
import { handleRecordRequest, recordRequestBody } from "@/lib/http/records";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export async function PATCH(
  request: Request,
  context: { params: Promise<{ recordId: string }> },
) {
  return handleRecordRequest(async () =>
    changeRecordAssociation(
      (await context.params).recordId,
      await recordRequestBody(request),
    ),
  );
}
