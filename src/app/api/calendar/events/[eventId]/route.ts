import {
  readCalendarEvent,
  updateCalendarEvent,
  deleteCalendarEvent,
} from "@/lib/data/calendar-events";
import {
  handleRecordRequest,
  recordRequestBody,
  RecordRequestError,
} from "@/lib/http/records";
import { isSameOrigin } from "@/lib/auth/origin";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
type Context = { params: Promise<{ eventId: string }> };
export async function GET(_request: Request, context: Context) {
  return handleRecordRequest(async () =>
    readCalendarEvent((await context.params).eventId),
  );
}
export async function PUT(request: Request, context: Context) {
  return handleRecordRequest(async () =>
    updateCalendarEvent(
      (await context.params).eventId,
      await recordRequestBody(request),
    ),
  );
}
export async function DELETE(request: Request, context: Context) {
  return handleRecordRequest(async () => {
    if (!isSameOrigin(request))
      throw new RecordRequestError(403, "Request origin is not allowed.");
    return deleteCalendarEvent((await context.params).eventId);
  });
}
