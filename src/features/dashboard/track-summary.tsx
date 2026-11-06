import "server-only";
import { readPrimaryAcademicTrack } from "@/lib/data/academic-tracks";
import { trackProgress } from "@/schemas/academic-track";
import { RecordAccessError } from "@/lib/data/academic-records";
import { AccountUnavailableError } from "@/lib/data/user-profile";
import {
  dashboardReadFailure,
  dashboardFailureMessage,
} from "@/lib/data/dashboard-error";
import {
  DashboardTrackProgress,
  type DashboardTrackData,
} from "./track-progress";

/** One existing authorized read; no list query, preference repair or duplicate API request. */
export async function DashboardTrackSummary() {
  let data: DashboardTrackData | null = null;
  let unavailableReason: string | undefined;
  try {
    const { target, track } = await readPrimaryAcademicTrack();
    if (target?.workspaceId && target.trackId && track) {
      const { percent, complete, total } = trackProgress(
        track.milestones,
        track.archived,
      );
      data = {
        name: track.name,
        type: track.type,
        status: track.status,
        targetDate: track.targetDate,
        progress: { percent, complete, total },
        href: `/academic-tracks?${new URLSearchParams({ workspace: target.workspaceId, track: target.trackId })}`,
      };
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
    <DashboardTrackProgress data={data} unavailableReason={unavailableReason} />
  );
}
