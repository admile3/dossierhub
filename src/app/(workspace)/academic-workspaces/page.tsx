import { PageHeader } from "@/components/shared/page-header";
import { requireSession } from "@/lib/auth/session";
import { ownProfile } from "@/lib/data/user-profile";
import { WorkspaceManager } from "@/features/workspaces/workspace-manager";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export default async function AcademicWorkspacesPage() {
  const identity = await requireSession();
  await ownProfile(identity);
  return (
    <>
      <PageHeader
        title="Academic Workspaces"
        description="Manage independent PhD Defense and Tenure contexts within your account."
      />
      <WorkspaceManager />
    </>
  );
}
