import { AuthenticatedShell } from "@/components/shared/authenticated-shell";
import { PageHeader } from "@/components/shared/page-header";
import { Library } from "@/features/library/library";
import { requireSession } from "@/lib/auth/session";
import { listAcademicRecords } from "@/lib/data/academic-records";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export default async function LibraryPage() {
  await requireSession();
  const initialPage = await listAcademicRecords({ status: "active" });
  return (
    <AuthenticatedShell activePage="library">
      <PageHeader
        title="Academic Record Library"
        description="Keep one canonical record of your academic accomplishments, independent of future dossiers."
      />
      <Library initialPage={initialPage} />
    </AuthenticatedShell>
  );
}
