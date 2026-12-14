import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { designSystemAvailable } from "@/lib/config/design-system";
import { appearanceBootstrapScript } from "@/features/appearance/preferences";
import { DesignSystem } from "@/features/design-system/design-system";
export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const metadata = {
  title: "DossierHub V2 UI Kit",
  robots: { index: false, follow: false },
};
export default async function DesignSystemPage() {
  const environment = {
    NODE_ENV: process.env.NODE_ENV,
    VERCEL_ENV: process.env.VERCEL_ENV,
    VERCEL_URL: process.env.VERCEL_URL,
    VERCEL_BRANCH_URL: process.env.VERCEL_BRANCH_URL,
  };
  if (!designSystemAvailable(environment, (await headers()).get("host")))
    notFound();
  // Deliberately outside (workspace): no session/profile reads or workspace provider.
  return (
    <>
      <script dangerouslySetInnerHTML={{ __html: appearanceBootstrapScript }} />
      <DesignSystem />
    </>
  );
}
