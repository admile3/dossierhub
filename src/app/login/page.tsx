import { redirect } from "next/navigation";
import { currentSession } from "@/lib/auth/session";
import { AppShell } from "@/components/shared/app-shell";
import { PageHeader } from "@/components/shared/page-header";
import { SignIn } from "@/features/auth/sign-in";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export default async function LoginPage() {
  if (await currentSession()) redirect("/dashboard");
  return (
    <AppShell>
      <PageHeader
        appearance="plain"
        title="Sign in to DossierHub"
        description="Use your Google account to access your private academic workspace."
      />
      <section className="surface-card mt-8 max-w-xl">
        <h2 className="mb-4 text-lg font-semibold">Welcome</h2>
        <SignIn />
      </section>
    </AppShell>
  );
}
