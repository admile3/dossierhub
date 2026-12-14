import { countUpcomingEvents } from "@/lib/data/calendar-events";
import { handleRecordRequest, RecordRequestError } from "@/lib/http/records";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export async function GET(request: Request) {
  return handleRecordRequest(() => {
    const params = new URL(request.url).searchParams;
    if (
      [...params.keys()].some((key) => key !== "timeZone") ||
      params.getAll("timeZone").length !== 1
    )
      throw new RecordRequestError(400, "Provide one timezone.");
    return countUpcomingEvents(params.get("timeZone"));
  });
}
