import Link from "next/link";
import { BookOpen, Plus } from "lucide-react";
import { PageHeader } from "@/components/shared/page-header";
import { dashboardSectionIds } from "./sections";

export function WelcomeActions({
  displayName,
}: {
  displayName: string | null;
}) {
  return (
    <section
      id={dashboardSectionIds.welcome}
      aria-label="Welcome and quick actions"
    >
      <PageHeader
        eyebrow="Dashboard"
        title="Your Academic Workspace"
        description={
          displayName
            ? `Welcome, ${displayName}. Review your records and return to your academic work.`
            : "Review your records and return to your academic work."
        }
      >
        <div className="dashboard-quick-actions">
          <Link
            href="/library?action=create"
            prefetch={false}
            className="button"
          >
            <Plus size={20} aria-hidden="true" />
            Add Academic Record
          </Link>
          <Link
            href="/library"
            prefetch={false}
            className="button button-secondary"
          >
            <BookOpen size={20} aria-hidden="true" />
            Open Record Library
          </Link>
        </div>
      </PageHeader>
    </section>
  );
}
