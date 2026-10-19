import {
  createAcademicRecord,
  listAcademicRecords,
} from "@/lib/data/academic-records";
import {
  handleRecordRequest,
  recordRequestBody,
  RecordRequestError,
} from "@/lib/http/records";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export async function GET(request: Request) {
  return handleRecordRequest(async () => {
    const parameters = new URL(request.url).searchParams;
    if ([...parameters.keys()].some((key) => parameters.getAll(key).length > 1))
      throw new RecordRequestError(
        400,
        "Repeated query parameters are not allowed.",
      );
    return listAcademicRecords(Object.fromEntries(parameters));
  });
}
export async function POST(request: Request) {
  return handleRecordRequest(
    async () => createAcademicRecord(await recordRequestBody(request)),
    201,
  );
}
