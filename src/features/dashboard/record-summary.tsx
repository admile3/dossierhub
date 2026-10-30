import "server-only";
import { readLibrarySummary } from "@/lib/data/academic-records";
import { RecordStatistics } from "./record-statistics";
/** Independent authorized aggregates; failures remain unavailable, never zero. */
export async function DashboardRecordSummary() {
  return <RecordStatistics summary={await readLibrarySummary()} />;
}
