import { listCalendarEntries } from "@/lib/data/calendar";
import { handleRecordRequest, RecordRequestError } from "@/lib/http/records";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export async function GET(request: Request) {
  return handleRecordRequest(async () => {
    const params = new URL(request.url).searchParams;
    if ([...params.keys()].some((key) => params.getAll(key).length > 1))
      throw new RecordRequestError(
        400,
        "Repeated calendar parameters are not allowed.",
      );
    return listCalendarEntries(Object.fromEntries(params));
  });
}
