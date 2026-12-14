import { PageHeader } from "@/components/shared/page-header";
import { requireSession } from "@/lib/auth/session";
import { ownProfile } from "@/lib/data/user-profile";
import { WorkspaceManager } from "@/features/workspaces/workspace-manager";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export default async function AcademicWorkspacesPage({
  searchParams,
}: {
  searchParams?: Promise<Record<string, string | string[] | undefined>>;
} = {}) {
  const identity = await requireSession();
  await ownProfile(identity);
  const focusCreate = (await searchParams)?.action === "create";
  return (
    <>
      <PageHeader
        appearance="plain"
        title="Academic Workspaces"
        description="Manage independent PhD Defense and Tenure contexts within your account."
      />
      <WorkspaceManager focusCreate={focusCreate} />
    </>
  );
}
