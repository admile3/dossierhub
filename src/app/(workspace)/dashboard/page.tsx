import { StarterList } from "@/features/getting-started/guide";
import { DashboardRecentSummary } from "@/features/dashboard/recent-summary";
import { RecentRecords } from "@/features/dashboard/recent-records";
import { Suspense } from "react";
import { DashboardRecordSummary } from "@/features/dashboard/record-summary";
import { RecordStatistics } from "@/features/dashboard/record-statistics";
import { Dashboard } from "@/features/dashboard/dashboard";
import { DashboardTrackSummary } from "@/features/dashboard/track-summary";
import { DashboardTrackProgress } from "@/features/dashboard/track-progress";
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
          appearance="plain"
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
      {Array.isArray(profile.gettingStarted) && (
        <StarterList initial={profile.gettingStarted} />
      )}
      <Dashboard
        displayName={profile.displayName}
        track={
          <Suspense fallback={<DashboardTrackProgress loading />}>
            <DashboardTrackSummary />
          </Suspense>
        }
        recent={
          <Suspense fallback={<RecentRecords records={null} loading />}>
            <DashboardRecentSummary />
          </Suspense>
        }
        summary={
          <Suspense
            fallback={
              <RecordStatistics
                summary={{ total: null, active: null }}
                loading
              />
            }
          >
            <DashboardRecordSummary />
          </Suspense>
        }
      />
    </>
  );
}
