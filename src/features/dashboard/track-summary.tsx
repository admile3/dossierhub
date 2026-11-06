import "server-only";
import { readPrimaryAcademicTrack } from "@/lib/data/academic-tracks";
import { dashboardTrackData, type DashboardTrackData } from "./track-data";
import { RecordAccessError } from "@/lib/data/academic-records";
import { AccountUnavailableError } from "@/lib/data/user-profile";
import {
  dashboardReadFailure,
  dashboardFailureMessage,
} from "@/lib/data/dashboard-error";
import { DashboardTrackCard } from "./track-card";

/** One existing authorized read; no list query, preference repair or duplicate API request. */
export async function DashboardTrackSummary() {
  let data: DashboardTrackData | null = null;
  let unavailableReason: string | undefined;
  try {
    const { target, track } = await readPrimaryAcademicTrack();
    if (target?.workspaceId && target.trackId && track) {
      data = dashboardTrackData(track);
    }
  } catch (error) {
    if (
      error instanceof RecordAccessError ||
      error instanceof AccountUnavailableError
    )
      throw error;
    unavailableReason = dashboardFailureMessage(dashboardReadFailure(error));
  }
  return (
    <DashboardTrackCard data={data} unavailableReason={unavailableReason} />
  );
}
