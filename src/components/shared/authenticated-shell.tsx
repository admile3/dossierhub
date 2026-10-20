import Link from "next/link";
import { BookOpen, GraduationCap, LayoutDashboard } from "lucide-react";
import { SignOut } from "@/features/auth/sign-out";

const destinations = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { href: "/library", label: "Academic Record Library", icon: BookOpen },
] as const;

/** Render only after the page's existing session and active-account checks. */
export function AuthenticatedShell({
  children,
  activePage,
}: {
  children: React.ReactNode;
  activePage: "dashboard" | "library";
}) {
  return (
    <div className="academic-shell">
      <a href="#workspace" className="workspace-skip-link">
        Skip to content
      </a>
      <header className="workspace-header">
        <div className="workspace-bar">
          <Link href="/dashboard" className="workspace-brand">
            <GraduationCap aria-hidden="true" size={28} />
            <span>DossierHub</span>
          </Link>
          <nav aria-label="Main navigation" className="workspace-navigation">
            {destinations.map(({ href, label, icon: Icon }) => (
              <Link
                key={href}
                href={href}
                aria-current={href === `/${activePage}` ? "page" : undefined}
              >
                <Icon aria-hidden="true" size={18} />
                <span>{label}</span>
              </Link>
            ))}
          </nav>
          <div className="workspace-account">
            <SignOut />
          </div>
        </div>
      </header>
      <main id="workspace" tabIndex={-1} className="workspace-content">
        {children}
      </main>
      <footer className="workspace-footer">
        DossierHub — Built for Academics
      </footer>
    </div>
  );
}
