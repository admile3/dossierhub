import Link from "next/link";
import { AuthenticatedShell } from "@/components/shared/authenticated-shell";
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
    <AuthenticatedShell activePage="dashboard">
      <PageHeader
        title={
          profile.displayName
            ? `Welcome, ${profile.displayName}`
            : "Welcome to DossierHub"
        }
        description="Your private academic workspace."
      />
      <section className="surface-card mt-8">
        <h2 className="text-lg font-semibold">Academic Record Library</h2>
        <p className="muted-text mt-3">
          Create and organize your academic accomplishments in one private
          library.
        </p>
        <Link href="/library" className="button mt-4">
          Open Academic Record Library
        </Link>
      </section>
    </AuthenticatedShell>
  );
}
