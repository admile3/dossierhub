import {
  milestoneInputSchema,
  milestoneFieldsSchema,
  trackMetadataSchema,
  type AcademicTrack,
} from "@/schemas/academic-track";
export const trackTypeLabels = {
  phd_completion: "PhD",
  tenure: "Tenure",
  promotion: "Promotion",
  certification: "Certification",
  custom: "Custom",
} as const;
export const institutionalLabels = {
  not_submitted: "Not Submitted",
  pending_review: "Pending Review",
  accepted: "Accepted",
  revisions_requested: "Revisions Requested",
  rejected: "Rejected",
  not_applicable: "Not Applicable",
} as const;
export function editableMilestone(
  milestone: AcademicTrack["milestones"][number],
) {
  return milestoneInputSchema.parse(
    Object.fromEntries(
      Object.keys(milestoneInputSchema.shape).map((key) => [
        key,
        milestone[key as keyof typeof milestone],
      ]),
    ),
  );
}
export function milestoneFields(
  milestone?: AcademicTrack["milestones"][number],
) {
  return milestoneFieldsSchema.parse(
    milestone
      ? Object.fromEntries(
          Object.keys(milestoneFieldsSchema.shape).map((key) => [
            key,
            milestone[key as keyof typeof milestone],
          ]),
        )
      : { title: "New milestone" },
  );
}
export function trackMetadata(track: AcademicTrack) {
  return trackMetadataSchema.parse(
    Object.fromEntries(
      Object.keys(trackMetadataSchema.shape).map((key) => [
        key,
        track[key as keyof typeof track],
      ]),
    ),
  );
}
export function newTrackId() {
  return crypto.randomUUID().replaceAll("-", "").slice(0, 20);
}
export class TrackRequestError extends Error {
  constructor(
    message: string,
    public status: number,
  ) {
    super(message);
  }
}
export async function trackRequest<T>(
  url: string,
  options?: RequestInit,
): Promise<T> {
  const response = await fetch(url, {
    credentials: "same-origin",
    cache: "no-store",
    ...options,
  });
  let body;
  try {
    body = await response.json();
  } catch {
    throw new TrackRequestError(
      "The response could not be confirmed. Reload before retrying a change.",
      response.status,
    );
  }
  if (!response.ok)
    throw new TrackRequestError(
      body?.error ??
        "Unable to complete the track request. Your draft is retained.",
      response.status,
    );
  return body as T;
}
export const trackURL = (workspaceId: string, trackId?: string) =>
  `/academic-tracks?${new URLSearchParams({ workspace: workspaceId, ...(trackId ? { track: trackId } : {}) })}`;

export type TrackSummary = Omit<AcademicTrack, "milestones" | "phases"> & {
  milestoneCount: number;
  phaseCount: number;
  progress: ReturnType<typeof import("@/schemas/academic-track").trackProgress>;
};
export type TrackPage = { tracks: TrackSummary[]; nextCursor: string | null };
