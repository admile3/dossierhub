import "server-only";
import { readRecentAcademicRecords } from "@/lib/data/academic-records";
import { RecordAccessError } from "@/lib/data/academic-records";
import { AccountUnavailableError } from "@/lib/data/user-profile";
import { RecentRecords } from "./recent-records";
export async function DashboardRecentSummary() {
  let records: Awaited<ReturnType<typeof readRecentAcademicRecords>> | null =
    null;
  try {
    records = await readRecentAcademicRecords();
  } catch (error) {
    if (
      error instanceof RecordAccessError ||
      error instanceof AccountUnavailableError
    )
      throw error;
  }
  return <RecentRecords records={records} />;
}
