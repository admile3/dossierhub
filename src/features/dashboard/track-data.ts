import { trackProgress, type AcademicTrack } from "@/schemas/academic-track";
import { trackURL } from "@/features/academic-tracks/track-fields";

/** Display-only projection; no milestone content, decisions, owner or history. */
export type DashboardTrackData = {
  name: string;
  type: AcademicTrack["type"];
  status: AcademicTrack["status"];
  targetDate: string;
  href: string;
  progress: Pick<
    ReturnType<typeof trackProgress>,
    "percent" | "complete" | "total"
  >;
};
export function dashboardTrackData(track: AcademicTrack): DashboardTrackData {
  const { percent, complete, total } = trackProgress(
    track.milestones,
    track.archived,
  );
  return {
    name: track.name,
    type: track.type,
    status: track.status,
    targetDate: track.targetDate,
    href: trackURL(track.workspaceId, track.id),
    progress: { percent, complete, total },
  };
}
