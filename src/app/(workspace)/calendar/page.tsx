import { Suspense } from "react";
import { requireSession } from "@/lib/auth/session";
import { ownProfile } from "@/lib/data/user-profile";
import { Calendar } from "@/features/calendar/calendar";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export default async function CalendarPage() {
  await ownProfile(await requireSession());
  return (
    <Suspense fallback={<p role="status">Loading calendar…</p>}>
      <Calendar />
    </Suspense>
  );
}
