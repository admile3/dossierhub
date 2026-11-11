"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useGuardedHistory } from "@/components/shared/guarded-history";
import type { DraftGuard } from "@/components/shared/use-panel-draft";
import { recordIdSchema } from "@/schemas/record";
export function parseTrackLocation(url: string) {
  const params = new URL(url, "https://local.invalid").searchParams;
  if (
    [...params.keys()].some(
      (key) =>
        !["workspace", "track"].includes(key) ||
        params.getAll(key).length !== 1,
    )
  )
    throw Error("This Academic Tracks link is invalid.");
  const workspaceId = params.has("workspace")
    ? recordIdSchema.parse(params.get("workspace"))
    : null;
  const trackId = params.has("track")
    ? recordIdSchema.parse(params.get("track"))
    : null;
  if (trackId && !workspaceId)
    throw Error("Choose the workspace for this track link.");
  return { workspaceId, trackId };
}
/** One shared history owner; panel drafts delegate Back/Forward here. */
export function useTrackNavigation(
  onAccepted: () => void,
  isBusy: () => boolean,
) {
  const key = useSearchParams()?.toString() ?? "";
  const [url, setURL] = useState("");
  const guard = useRef<DraftGuard | null>(null);
  const accepted = useRef("");
  const update = () => {
    accepted.current = location.pathname + location.search;
    setURL(accepted.current);
    onAccepted();
  };
  useEffect(() => {
    const next = location.pathname + location.search;
    if (next !== accepted.current && !isBusy()) {
      const apply = () => {
        accepted.current = next;
        setURL(next);
        onAccepted();
      };
      if (guard.current) guard.current(apply);
      else apply();
    }
  }, [key, onAccepted, isBusy]);
  const history = useGuardedHistory(
    (next) => {
      if (new URL(next).pathname !== "/academic-tracks") {
        window.location.assign(next);
        return;
      }
      update();
    },
    (resume) => {
      if (isBusy()) return false;
      if (!guard.current) return true;
      let synchronous = true,
        allowed = false;
      guard.current(() => {
        if (synchronous) allowed = true;
        else {
          onAccepted();
          resume?.();
        }
      });
      synchronous = false;
      return allowed;
    },
  );
  const request = (proceed: () => void) => {
    if (isBusy()) return;
    const finish = () => {
      onAccepted();
      proceed();
    };
    if (guard.current) guard.current(finish);
    else finish();
  };
  return {
    url,
    request,
    setGuard: useCallback((value: DraftGuard | null) => {
      guard.current = value;
    }, []),
    navigate: (next: string, confirmed = false) => {
      const proceed = () => {
        history.write(next);
        update();
      };
      if (confirmed) proceed();
      else request(proceed);
    },
  };
}
