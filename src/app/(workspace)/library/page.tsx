import { Suspense } from "react";
import { PageHeader } from "@/components/shared/page-header";
import { Library } from "@/features/library/library";
import { LibraryLoading } from "@/features/library/library-loading";
import { requireSession } from "@/lib/auth/session";
import { listAcademicRecords } from "@/lib/data/academic-records";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

async function LibraryRecords() {
  // This data operation independently verifies the session and active account.
  const initialPage = await listAcademicRecords({ status: "active" });
  return <Library initialPage={initialPage} />;
}

export default async function LibraryPage() {
  await requireSession();
  return (
    <>
      <PageHeader
        title="Academic Record Library"
        description="Keep one canonical record of your academic accomplishments, independent of future dossiers."
      />
      <Suspense fallback={<LibraryLoading />}>
        <LibraryRecords />
      </Suspense>
    </>
  );
}
