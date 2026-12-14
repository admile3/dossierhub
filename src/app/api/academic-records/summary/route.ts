import { readLibrarySummary } from "@/lib/data/academic-records";
import { handleRecordRequest } from "@/lib/http/records";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export async function GET() {
  return handleRecordRequest(readLibrarySummary);
}
