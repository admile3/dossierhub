import { requireSession } from "@/lib/auth/session";
import { ownProfile } from "@/lib/data/user-profile";
import { Requirements } from "@/features/requirements/requirements";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export default async function RequirementsPage() {
  await ownProfile(await requireSession());
  return <Requirements />;
}
