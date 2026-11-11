import { Suspense } from "react";
import { requireSession } from "@/lib/auth/session";
import { ownProfile } from "@/lib/data/user-profile";
import { UniversalSearch } from "@/features/search/universal-search";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export default async function SearchPage() {
  await ownProfile(await requireSession());
  return (
    <Suspense fallback={<p role="status">Loading search…</p>}>
      <UniversalSearch />
    </Suspense>
  );
}
