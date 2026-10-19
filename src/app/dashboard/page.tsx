import { AppShell } from "@/components/shared/app-shell";
import { PageHeader } from "@/components/shared/page-header";
import { requireSession } from "@/lib/auth/session";
import { AccountUnavailableError, ownProfile } from "@/lib/data/user-profile";
import { SignOut } from "@/features/auth/sign-out";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export default async function DashboardPage() {
  const identity = await requireSession();
  let profile;
  try {
    profile = await ownProfile(identity);
  } catch (error) {
    if (!(error instanceof AccountUnavailableError)) throw error;
    return (
      <AppShell>
        <PageHeader
          title="Account unavailable"
          description="Your account is not active. Please contact the administrator."
        >
          <SignOut />
        </PageHeader>
      </AppShell>
    );
  }
  return (
    <AppShell>
      <PageHeader
        title={
          profile.displayName
            ? `Welcome, ${profile.displayName}`
            : "Welcome to DossierHub"
        }
        description="Your private academic workspace."
      >
        <SignOut />
      </PageHeader>
      <section className="surface-card mt-8">
        <h2 className="text-lg font-semibold">
          Your workspace is taking shape
        </h2>
        <p className="muted-text mt-3">
          Academic records, preparation tools, and dossier building are coming
          in future updates.
        </p>
      </section>
    </AppShell>
  );
}
