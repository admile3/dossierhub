import {
  readAcademicRecord,
  updateAcademicRecord,
  setAcademicRecordStatus,
} from "@/lib/data/academic-records";
import { handleRecordRequest, recordRequestBody } from "@/lib/http/records";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
type Context = { params: Promise<{ recordId: string }> };
export async function GET(_request: Request, context: Context) {
  return handleRecordRequest(async () =>
    readAcademicRecord((await context.params).recordId),
  );
}
export async function PUT(request: Request, context: Context) {
  return handleRecordRequest(async () =>
    updateAcademicRecord(
      (await context.params).recordId,
      await recordRequestBody(request),
    ),
  );
}
export async function PATCH(request: Request, context: Context) {
  return handleRecordRequest(async () =>
    setAcademicRecordStatus(
      (await context.params).recordId,
      await recordRequestBody(request),
    ),
  );
}
