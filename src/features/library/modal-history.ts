"use client";
import { useCallback } from "react";
import { useGuardedHistory } from "@/components/shared/guarded-history";
export { useGuardedHistory } from "@/components/shared/guarded-history";
import { parseLibraryNavigation, type LibraryNavigation } from "./navigation";
import type { ItemReference } from "@/schemas/reference";

export function navigationFromURL(url: string): LibraryNavigation {
  const parameters = new URL(url, "http://library.invalid").searchParams;
  const input: Record<string, string | string[]> = {};
  for (const key of parameters.keys()) {
    const values = parameters.getAll(key);
    input[key] = values.length > 1 ? values : values[0];
  }
  return parseLibraryNavigation(input);
}
export function modalURL(url: string, target: ItemReference | "create" | null) {
  const next = new URL(url, "http://library.invalid");
  next.searchParams.delete("record");
  next.searchParams.delete("attachment");
  if (next.searchParams.get("action") === "create")
    next.searchParams.delete("action");
  if (target === "create") next.searchParams.set("action", "create");
  else if (target) {
    next.searchParams.set(
      "record",
      target.type === "academicRecord" ? target.id : target.recordId,
    );
    if (target.type === "supportingDocument")
      next.searchParams.set("attachment", target.id);
  }
  return next.pathname + next.search + next.hash;
}
export function useModalHistory(
  onNavigate: (navigation: LibraryNavigation) => void,
  canLeave: (resume?: () => void) => boolean,
) {
  const { write } = useGuardedHistory(
    (url) => onNavigate(navigationFromURL(url)),
    canLeave,
  );
  return useCallback(
    (
      target: ItemReference | "create" | null,
      mode: "push" | "replace" = "push",
    ) => {
      write(modalURL(window.location.href, target), mode);
    },
    [write],
  );
}
