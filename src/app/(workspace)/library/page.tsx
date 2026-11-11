import { resolveLibraryReference } from "@/lib/data/references";
import { referenceHref } from "@/schemas/reference";
import {
  parseLibraryNavigation,
  type LibraryNavigation,
} from "@/features/library/navigation";
import { Suspense } from "react";
import { Library } from "@/features/library/library";
import { LibraryLoading } from "@/features/library/library-loading";
import { requireSession } from "@/lib/auth/session";
import {
  listAcademicRecords,
  readLibrarySummary,
} from "@/lib/data/academic-records";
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
  const [initialPage, initialSummary] = await Promise.all([
    listAcademicRecords({
      status: target?.record?.status ?? "active",
      ...(navigation.category ? { category: navigation.category } : {}),
    }),
    readLibrarySummary(),
  ]);
  return (
    <Library
      key={`${navigation.category}:${navigation.create}:${navigation.target ? referenceHref(navigation.target) : navigation.invalidTarget}`}
      initialPage={initialPage}
      initialSummary={initialSummary}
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
    <Suspense fallback={<LibraryLoading />}>
      <LibraryRecords navigation={navigation} />
    </Suspense>
  );
}
