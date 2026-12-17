import { GettingStarted } from "@/features/getting-started/guide";
import { requireSession } from "@/lib/auth/session";
import { ownProfile } from "@/lib/data/user-profile";
export default async function GuidePage() {
  const profile = await ownProfile(await requireSession());
  return <GettingStarted automatic={profile.gettingStarted === "welcome"} />;
}
