import {
  createCalendarEvent,
  listNativeCalendarEvents,
} from "@/lib/data/calendar-events";
import {
  handleRecordRequest,
  recordRequestBody,
  RecordRequestError,
} from "@/lib/http/records";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export async function GET(request: Request) {
  return handleRecordRequest(() => {
    const params = new URL(request.url).searchParams;
    if ([...params.keys()].some((key) => params.getAll(key).length > 1))
      throw new RecordRequestError(
        400,
        "Repeated event parameters are not allowed.",
      );
    return listNativeCalendarEvents(Object.fromEntries(params));
  });
}
export async function POST(request: Request) {
  return handleRecordRequest(
    async () => createCalendarEvent(await recordRequestBody(request)),
    201,
  );
}
