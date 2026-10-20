import { resolveLibraryReference } from "@/lib/data/references";
import { referenceHref } from "@/schemas/reference";
import {
  parseLibraryNavigation,
  type LibraryNavigation,
} from "@/features/library/navigation";
import { Suspense } from "react";
import { PageHeader } from "@/components/shared/page-header";
import { Library } from "@/features/library/library";
import { LibraryLoading } from "@/features/library/library-loading";
import { requireSession } from "@/lib/auth/session";
import { listAcademicRecords } from "@/lib/data/academic-records";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

async function LibraryRecords({
  navigation,
}: {
  navigation: LibraryNavigation;
}) {
  // This data operation independently verifies the session and active account.
  const target = navigation.target
    ? await resolveLibraryReference(navigation.target)
    : null;
  const initialPage = await listAcademicRecords({
    status: target?.record?.status ?? "active",
    ...(navigation.category ? { category: navigation.category } : {}),
  });
  return (
    <Library
      key={`${navigation.category}:${navigation.create}:${navigation.target ? referenceHref(navigation.target) : navigation.invalidTarget}`}
      initialPage={initialPage}
      initialTarget={target}
      invalidTarget={navigation.invalidTarget}
      initialCategory={navigation.category}
      initialCreate={navigation.create}
    />
  );
}

export default async function LibraryPage({
  searchParams,
}: {
  searchParams?: Promise<Record<string, string | string[] | undefined>>;
} = {}) {
  await requireSession();
  const navigation = parseLibraryNavigation((await searchParams) ?? {});
  return (
    <>
      <PageHeader
        title="Record Library"
        description="Account-wide records and supporting documents. Workspace selection does not filter this Library."
      />
      <Suspense fallback={<LibraryLoading />}>
        <LibraryRecords navigation={navigation} />
      </Suspense>
    </>
  );
}
