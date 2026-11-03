import { requireSession } from "@/lib/auth/session";
import { ownProfile } from "@/lib/data/user-profile";
import { AcademicTracks } from "@/features/academic-tracks/academic-tracks";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export default async function AcademicTracksPage() {
  await ownProfile(await requireSession());
  return <AcademicTracks />;
}
