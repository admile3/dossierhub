import {
  readPrimaryAcademicTrack,
  selectPrimaryAcademicTrack,
} from "@/lib/data/academic-tracks";
import { handleRecordRequest, recordRequestBody } from "@/lib/http/records";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export async function GET() {
  return handleRecordRequest(readPrimaryAcademicTrack);
}
export async function PATCH(request: Request) {
  return handleRecordRequest(async () =>
    selectPrimaryAcademicTrack(await recordRequestBody(request)),
  );
}
