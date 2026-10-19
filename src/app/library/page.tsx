import Link from "next/link";
import { AppShell } from "@/components/shared/app-shell";
import { PageHeader } from "@/components/shared/page-header";
import { SignOut } from "@/features/auth/sign-out";
import { Library } from "@/features/library/library";
import { requireSession } from "@/lib/auth/session";
import { listAcademicRecords } from "@/lib/data/academic-records";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export default async function LibraryPage() {
  await requireSession();
  const initialPage = await listAcademicRecords({ status: "active" });
  return (
    <AppShell>
      <PageHeader
        title="Academic Record Library"
        description="Keep one canonical record of your academic accomplishments, independent of future dossiers."
      >
        <div className="flex flex-wrap gap-3">
          <Link href="/dashboard" className="button button-secondary">
            Dashboard
          </Link>
          <SignOut />
        </div>
      </PageHeader>
      <Library initialPage={initialPage} />
    </AppShell>
  );
}
