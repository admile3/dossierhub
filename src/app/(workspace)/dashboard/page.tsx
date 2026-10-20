import Link from "next/link";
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
    <>
      <PageHeader
        title={
          profile.displayName
            ? `Welcome, ${profile.displayName}`
            : "Welcome to DossierHub"
        }
        description="Your private academic workspace."
      />
      <section className="surface-card ui-section">
        <h2 className="text-lg font-semibold">Record Library</h2>
        <p className="muted-text ui-space-top-sm">
          Create and organize your academic accomplishments in one private
          library.
        </p>
        <Link href="/library" className="button ui-space-top">
          Open Record Library
        </Link>
      </section>
    </>
  );
}
