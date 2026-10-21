import { requireSession } from "@/lib/auth/session";
import { ownProfile } from "@/lib/data/user-profile";
import { TagManager } from "@/features/tags/tag-manager";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export default async function TagsPage() {
  await ownProfile(await requireSession());
  return <TagManager />;
}
