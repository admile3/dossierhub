"use client";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import {
  requestPanelNavigation,
  hasActivePanelDraft,
} from "@/components/shared/use-panel-draft";
import type {
  AcademicWorkspace,
  WorkspacePage,
} from "@/schemas/academic-workspace";

export async function workspaceRequest<T>(
  url: string,
  options?: RequestInit,
): Promise<T> {
  const response = await fetch(url, { cache: "no-store", ...options });
  const body = await response.json();
  if (!response.ok)
    throw new Error(
      body.error ?? "The workspace request failed. Please try again.",
    );
  return body as T;
}
export const workspaceMutation = (
  body: unknown,
  method = "PATCH",
): RequestInit => ({
  method,
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify(body),
});
type WorkspaceContext = {
  workspaces: AcademicWorkspace[];
  selected: AcademicWorkspace | null;
  nextCursor: string | null;
  loading: boolean;
  busy: boolean;
  error: string;
  refresh: () => Promise<void>;
  loadMore: () => Promise<void>;
  select: (id: string | null) => Promise<void>;
};
const Context = createContext<WorkspaceContext | null>(null);
export const useAcademicWorkspaces = () => useContext(Context);
export function AcademicWorkspaceProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const [page, setPage] = useState<WorkspacePage>({
    workspaces: [],
    selectedWorkspace: null,
    nextCursor: null,
  });
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const revision = useRef(0);
  const operation = useRef(false);
  const refresh = useCallback(async () => {
    const current = ++revision.current;
    try {
      const result = await workspaceRequest<WorkspacePage>(
        "/api/academic-workspaces",
      );
      if (current === revision.current) {
        setPage(result);
        setError("");
      }
    } catch (error) {
      if (current === revision.current) {
        setError(
          error instanceof Error
            ? error.message
            : "Unable to load academic workspaces.",
        );
        // Do not retain a possibly archived/stale working context on validation failure.
        setPage({ workspaces: [], selectedWorkspace: null, nextCursor: null });
      }
      throw error;
    } finally {
      if (current === revision.current) setLoading(false);
    }
  }, []);
  useEffect(() => {
    const reload = () => {
      if (!operation.current && !hasActivePanelDraft())
        void refresh().catch(() => {});
    };
    reload();
    window.addEventListener("focus", reload);
    return () => {
      window.removeEventListener("focus", reload);
    };
  }, [refresh]);
  async function select(id: string | null, permitted = false) {
    if (!permitted && !requestPanelNavigation(() => void select(id, true)))
      return;
    if (operation.current) return;
    operation.current = true;
    setBusy(true);
    setError("");
    ++revision.current;
    // Clear while the server verifies selection; selection never authorizes operations.
    setPage((old) => ({ ...old, selectedWorkspace: null }));
    try {
      await workspaceRequest(
        "/api/academic-workspaces/selection",
        workspaceMutation({ workspaceId: id }),
      );
      await refresh();
    } catch (error) {
      setError(
        error instanceof Error ? error.message : "Workspace selection failed.",
      );
      throw error;
    } finally {
      operation.current = false;
      setBusy(false);
    }
  }
  async function loadMore() {
    if (operation.current || !page.nextCursor) return;
    operation.current = true;
    setBusy(true);
    const current = ++revision.current;
    try {
      const result = await workspaceRequest<WorkspacePage>(
        `/api/academic-workspaces?cursor=${page.nextCursor}`,
      );
      if (current === revision.current) {
        setPage((old) => ({
          ...result,
          workspaces: [
            ...old.workspaces,
            ...result.workspaces.filter(
              (item) =>
                !old.workspaces.some((previous) => previous.id === item.id),
            ),
          ],
        }));
        setError("");
      }
    } catch (error) {
      setError(
        error instanceof Error
          ? error.message
          : "Unable to load more workspaces.",
      );
    } finally {
      operation.current = false;
      setBusy(false);
    }
  }
  return (
    <Context.Provider
      value={{
        workspaces: page.workspaces,
        selected: page.selectedWorkspace,
        nextCursor: page.nextCursor,
        loading,
        busy,
        error,
        refresh,
        loadMore,
        select,
      }}
    >
      {children}
    </Context.Provider>
  );
}
