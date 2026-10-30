import {
  dashboardReadFailure,
  dashboardFailureMessage,
} from "@/lib/data/dashboard-error";
import "server-only";
import { readRecentAcademicRecords } from "@/lib/data/academic-records";
import { RecordAccessError } from "@/lib/data/academic-records";
import { AccountUnavailableError } from "@/lib/data/user-profile";
import { RecentRecords } from "./recent-records";
export async function DashboardRecentSummary() {
  let records: Awaited<ReturnType<typeof readRecentAcademicRecords>> | null =
    null;
  let unavailableReason: string | undefined;
  try {
    records = await readRecentAcademicRecords();
  } catch (error) {
    if (
      error instanceof RecordAccessError ||
      error instanceof AccountUnavailableError
    )
      throw error;
    unavailableReason = dashboardFailureMessage(dashboardReadFailure(error));
  }
  return (
    <RecentRecords records={records} unavailableReason={unavailableReason} />
  );
}
