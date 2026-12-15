import { redirect } from "next/navigation";
import { currentSession } from "@/lib/auth/session";
import { PublicShell } from "@/components/shared/public-shell";
import { SignIn } from "@/features/auth/sign-in";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export default async function LoginPage() {
  if (await currentSession()) redirect("/dashboard");
  return (
    <PublicShell>
      <section className="public-login">
        <div className="public-login-photo" aria-hidden="true" />
        <div className="public-login-content">
          <h1>Sign in to DossierHub</h1>
          <p>
            Use your Google account to access your private academic workspace.
          </p>
          <SignIn />
        </div>
      </section>
    </PublicShell>
  );
}
