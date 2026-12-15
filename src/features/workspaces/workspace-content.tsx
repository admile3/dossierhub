"use client";
import { GettingStarted } from "../getting-started/guide";
import Link from "next/link";
import { Fragment, useEffect, useRef, type ReactNode } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useAcademicWorkspaces } from "./workspace-context";
export function WorkspaceContent({
  showWelcome,
  serverScope,
  children,
}: {
  showWelcome?: boolean;
  serverScope: string | null;
  children: ReactNode;
}) {
  const context = useAcademicWorkspaces(),
    router = useRouter(),
    path = usePathname();
  const requested = useRef<string | null>(null);
  const id = context?.selected?.id ?? null;
  const accountPage =
    path === "/getting-started" ||
    path === "/academic-workspaces" ||
    path === "/library/tags";
  const mismatch = !accountPage && !context?.loading && id !== serverScope;
  useEffect(() => {
    if (mismatch && requested.current !== id) {
      requested.current = id;
      router.refresh();
    }
    if (!mismatch) requested.current = null;
  }, [mismatch, id, router]);
  if (accountPage) return children;
  if (showWelcome && path === "/dashboard") return <GettingStarted automatic />;
  if (context?.loading || context?.busy || mismatch)
    return <p role="status">Loading selected workspace…</p>;
  if (context?.error) return <p role="alert">{context.error}</p>;
  if (!id)
    return (
      <section className="surface-card ui-stack">
        <h1>Choose a workspace</h1>
        <p>
          Select an active workspace in the sidebar, or create one in{" "}
          <Link className="text-link" href="/academic-workspaces">
            Manage workspaces
          </Link>
          .
        </p>
      </section>
    );
  return <Fragment key={id}>{children}</Fragment>;
}
