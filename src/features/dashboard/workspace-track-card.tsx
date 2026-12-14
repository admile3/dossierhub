"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useAcademicWorkspaces } from "@/features/workspaces/workspace-context";
import {
  trackRequest,
  trackURL,
} from "@/features/academic-tracks/track-fields";
import type { AcademicTrack } from "@/schemas/academic-track";
import { DashboardTrackProgress } from "./track-progress";
import { dashboardTrackData } from "./track-data";
export function WorkspaceTrackCard() {
  const context = useAcademicWorkspaces();
  const id = context?.selected?.id ?? null;
  const [state, setState] = useState<{
    scope: string;
    track: AcademicTrack | null;
    kind: string;
    error?: string;
  } | null>(null);
  useEffect(() => {
    if (!id) return;
    const abort = new AbortController();
    void trackRequest<{ state: string; track: AcademicTrack | null }>(
      `/api/academic-workspaces/${id}/tracks/current`,
      { signal: abort.signal },
    )
      .then((r) => {
        if (!abort.signal.aborted)
          setState({ scope: id, track: r.track, kind: r.state });
      })
      .catch(() => {
        if (!abort.signal.aborted)
          setState({
            scope: id,
            track: null,
            kind: "error",
            error:
              "Workspace track could not be loaded. Refresh Dashboard to retry.",
          });
      });
    return () => abort.abort();
  }, [id]);
  const current = state?.scope === id ? state : null;
  if (!id)
    return (
      <section className="surface-card">
        <h2>Academic Track Progress</h2>
        <p>Choose a workspace to see its progress.</p>
      </section>
    );
  if (!current) return <DashboardTrackProgress loading />;
  if (current.error)
    return <DashboardTrackProgress unavailableReason={current.error} />;
  if (current.track)
    return <DashboardTrackProgress data={dashboardTrackData(current.track)} />;
  return (
    <section className="surface-card ui-stack dashboard-primary-track">
      <h2>Academic Track Progress</h2>
      <p>
        {current.kind === "conflict"
          ? "This workspace has multiple nonarchived tracks. Review them and explicitly archive alternatives; no track has been selected or changed."
          : "No track in this workspace yet. Create one to organize its milestones."}
      </p>
      <Link className="button button-primary" href={trackURL(id)}>
        {current.kind === "conflict"
          ? "Review workspace tracks"
          : "Create Academic Track"}
      </Link>
    </section>
  );
}
