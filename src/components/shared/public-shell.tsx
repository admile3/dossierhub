import Link from "next/link";
import { GraduationCap } from "lucide-react";

export function PublicShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="public-campus">
      <header>
        <Link href="/" className="public-brand" aria-label="DossierHub">
          <GraduationCap aria-hidden="true" size={30} />
          <span>
            Dossier<em>Hub</em>
          </span>
        </Link>
        <span>Foundation preview</span>
      </header>
      <main>{children}</main>
    </div>
  );
}
