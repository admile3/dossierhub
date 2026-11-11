"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useGuardedHistory } from "@/components/shared/guarded-history";
import type { DraftGuard } from "@/components/shared/use-panel-draft";
/** One accepted-URL owner; editors delegate history to this shared guard. */
export function useTaskNavigation() {
  const routingKey = useSearchParams()?.toString() ?? "";
  const guard = useRef<DraftGuard | null>(null);
  const [url, setURL] = useState("");
  const accepted = useRef("");
  const update = () => {
    accepted.current = location.pathname + location.search;
    setURL(accepted.current);
  };
  useEffect(() => {
    const initial = () => {
      accepted.current = location.pathname + location.search;
      setURL(accepted.current);
    };
    initial();
  }, [routingKey]);
  const history = useGuardedHistory(
    (next) => {
      if (new URL(next).pathname !== "/requirements") {
        window.location.assign(next);
        return;
      }
      update();
    },
    (resume) => {
      const old = new URL(accepted.current || location.href, location.href),
        next = new URL(location.href);
      for (const key of ["record", "attachment"]) {
        old.searchParams.delete(key);
        next.searchParams.delete(key);
      }
      if (old.pathname + old.search === next.pathname + next.search)
        return true;
      if (!guard.current) return true;
      let checking = true,
        allowed = false;
      guard.current(() => {
        if (checking) allowed = true;
        else resume?.();
      });
      checking = false;
      return allowed;
    },
  );
  return {
    url,
    setGuard: useCallback((value: DraftGuard | null) => {
      guard.current = value;
    }, []),
    clearTarget: () => {
      const next = new URL(location.href);
      for (const key of ["workspace", "requirement", "task"])
        next.searchParams.delete(key);
      history.write(next.pathname + next.search, "replace");
      update();
    },
  };
}
