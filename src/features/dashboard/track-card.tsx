"use client";
import { useEffect, useRef, useState } from "react";
import { DashboardTrackProgress } from "./track-progress";
import { dashboardTrackData, type DashboardTrackData } from "./track-data";
import { PrimaryTrackSelector } from "./track-selector";
import { trackRequest } from "@/features/academic-tracks/track-fields";
import { workspaceMutation } from "@/features/workspaces/workspace-context";
import type { AcademicTrack } from "@/schemas/academic-track";

type Target = { workspaceId: string; trackId: string };
export function DashboardTrackCard({
  data,
  unavailableReason,
}: {
  data: DashboardTrackData | null;
  unavailableReason?: string;
}) {
  const [current, setCurrent] = useState(data);
  const [choosing, setChoosing] = useState(!data && !unavailableReason);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState("");
  const [error, setError] = useState("");
  const [confirming, setConfirming] = useState(false);
  const operation = useRef(false),
    mounted = useRef(true);
  const changeButton = useRef<HTMLButtonElement>(null);
  const wasChoosing = useRef(choosing);
  useEffect(() => {
    if (!choosing && wasChoosing.current) changeButton.current?.focus();
    wasChoosing.current = choosing;
  }, [choosing]);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  async function save(target?: Target) {
    if (operation.current) return;
    operation.current = true;
    setBusy(true);
    setError("");
    setFeedback("");
    let persisted = confirming;
    try {
      if (target && !confirming) {
        await trackRequest(
          "/api/academic-tracks/primary",
          workspaceMutation(target),
        );
        persisted = true;
      }
      const result = await trackRequest<{
        target: Target | null;
        track: AcademicTrack | null;
      }>("/api/academic-tracks/primary");
      if (!mounted.current) return;
      setCurrent(
        result.target && result.track ? dashboardTrackData(result.track) : null,
      );
      setConfirming(false);
      if (result.target && result.track) {
        setChoosing(false);
        setFeedback(
          target &&
            (result.target.trackId !== target.trackId ||
              result.target.workspaceId !== target.workspaceId)
            ? "The primary track changed during selection. Showing the latest saved preference."
            : "Primary track selected.",
        );
      } else {
        setError(
          "This primary track is no longer available. Choose another track.",
        );
      }
    } catch {
      if (!mounted.current) return;
      if (persisted) {
        setCurrent(null);
        setConfirming(true);
      }
      setError(
        persisted
          ? "Your preference was saved, but track details could not be refreshed. Retry confirmation."
          : "Primary track selection could not be confirmed. Retry or reload Dashboard to check the saved preference.",
      );
    } finally {
      operation.current = false;
      if (mounted.current) setBusy(false);
    }
  }
  return (
    <DashboardTrackProgress
      data={current}
      unavailableReason={unavailableReason}
      actions={
        current && !choosing && !unavailableReason ? (
          <button
            ref={changeButton}
            className="button button-secondary"
            onClick={() => {
              setChoosing(true);
              setFeedback("");
            }}
          >
            Change Track
          </button>
        ) : undefined
      }
    >
      <div
        role="status"
        className={
          feedback === "Primary track selected."
            ? "dashboard-track-announcement"
            : "text-sm"
        }
        hidden={!feedback}
      >
        {feedback}
      </div>
      {error && <p role="alert">{error}</p>}
      {confirming ? (
        <button
          className="button button-secondary"
          disabled={busy}
          onClick={() => void save()}
        >
          {busy ? "Confirming…" : "Retry confirmation"}
        </button>
      ) : (
        choosing && (
          <PrimaryTrackSelector
            busy={busy}
            onSelect={(target) => void save(target)}
          />
        )
      )}
      {busy && (
        <p role="status">
          {confirming ? "Confirming primary track…" : "Saving primary track…"}
        </p>
      )}
      {choosing && current && (
        <div>
          <button
            className="button button-text"
            disabled={busy}
            onClick={() => {
              setChoosing(false);
              setError("");
            }}
          >
            Cancel change
          </button>
        </div>
      )}
    </DashboardTrackProgress>
  );
}
