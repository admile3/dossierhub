import { WorkspaceContent } from "@/features/workspaces/workspace-content";
import { selectedWorkspaceId } from "@/lib/data/workspace-scope";
import { AcademicWorkspaceProvider } from "@/features/workspaces/workspace-context";
import { appearanceBootstrapScript } from "@/features/appearance/preferences";
import { AuthenticatedShell } from "@/components/shared/authenticated-shell";
import { AppShell } from "@/components/shared/app-shell";
import { PageHeader } from "@/components/shared/page-header";
import { SignOut } from "@/features/auth/sign-out";
import { requireSession } from "@/lib/auth/session";
import { AccountUnavailableError, ownProfile } from "@/lib/data/user-profile";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export default async function WorkspaceLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const identity = await requireSession();
  let profile;
  try {
    profile = await ownProfile(identity);
  } catch (error) {
    if (!(error instanceof AccountUnavailableError)) throw error;
    return (
      <AppShell>
        <PageHeader
          appearance="plain"
          title="Account unavailable"
          description="Your account is not active. Please contact the administrator."
        >
          <SignOut />
        </PageHeader>
      </AppShell>
    );
  }
  const scope = await selectedWorkspaceId(identity);
  return (
    <>
      <script dangerouslySetInnerHTML={{ __html: appearanceBootstrapScript }} />
      <AcademicWorkspaceProvider>
        <AuthenticatedShell displayName={profile.displayName}>
          <WorkspaceContent
            showWelcome={profile.gettingStarted === "welcome"}
            serverScope={scope}
          >
            {children}
          </WorkspaceContent>
        </AuthenticatedShell>
      </AcademicWorkspaceProvider>
    </>
  );
}
