import { trackProgress, type AcademicTrack } from "@/schemas/academic-track";
import { trackURL } from "@/features/academic-tracks/track-fields";

/** Display-only projection; only the next milestone title/date; no decisions, owner or history. */
export type DashboardTrackData = {
  name: string;
  type: AcademicTrack["type"];
  status: AcademicTrack["status"];
  targetDate: string;
  href: string;
  nextMilestone?: { title: string; targetDate: string } | null;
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
  const next = track.milestones.find(
    (m) => !m.archived && m.completionStatus !== "completed",
  );
  return {
    nextMilestone: next
      ? { title: next.title, targetDate: next.targetDate }
      : null,
    name: track.name,
    type: track.type,
    status: track.status,
    targetDate: track.targetDate,
    href: trackURL(track.workspaceId, track.id),
    progress: { percent, complete, total },
  };
}
