import Link from "next/link";
import { ArrowRight, type LucideIcon } from "lucide-react";
import type { CSSProperties } from "react";
import { destinations } from "@/components/shared/navigation";

export type WorkspaceCardData = {
  id: string;
  title: string;
  description: string;
  href: string;
  icon: LucideIcon;
  accentColor?: string;
  status?: string;
};
export function WorkspaceCard({ data }: { data: WorkspaceCardData }) {
  const Icon = data.icon;
  return (
    <Link
      href={data.href}
      prefetch={false}
      className="surface-card dashboard-category-card"
      aria-labelledby={`workspace-${data.id}-title`}
      aria-describedby={`workspace-${data.id}-description`}
      style={
        {
          "--category-accent": data.accentColor ?? "var(--primary)",
        } as CSSProperties
      }
    >
      <div className="category-card-content">
        <div className="category-card-heading">
          <span className="category-icon">
            <Icon size={24} aria-hidden="true" />
          </span>
          <h3
            id={`workspace-${data.id}-title`}
            className="text-lg font-semibold"
          >
            {data.title}
          </h3>
        </div>
        <p
          id={`workspace-${data.id}-description`}
          className="muted-text text-sm"
        >
          {data.description}
        </p>
        {data.status && <p className="text-sm">{data.status}</p>}
        <span className="category-card-action text-sm font-semibold">
          Open <ArrowRight size={18} aria-hidden="true" />
        </span>
      </div>
    </Link>
  );
}
export function Workspaces() {
  return (
    <section
      className="surface-card ui-stack"
      aria-labelledby="dashboard-quick-access-title"
    >
      <div>
        <h2 id="dashboard-quick-access-title">Quick Access</h2>
        <p className="muted-text text-sm">
          Go directly to the tools you use most often.
        </p>
      </div>
      <div className="dashboard-access-grid">
        {destinations
          .filter((destination) =>
            ["library", "requirements", "calendar", "search"].includes(
              destination.id,
            ),
          )
          .sort(
            (a, b) =>
              ["library", "requirements", "calendar", "search"].indexOf(a.id) -
              ["library", "requirements", "calendar", "search"].indexOf(b.id),
          )
          .map((destination) => (
            <WorkspaceCard
              key={destination.id}
              data={{
                id: destination.id,
                title:
                  destination.id === "search"
                    ? "Universal Search"
                    : destination.label,
                href: destination.href,
                icon: destination.icon,
                description: (
                  {
                    library: "Manage records and supporting documents.",
                    requirements: "Review requirements and their tasks.",
                    calendar: "View appointments and academic dates.",
                    search: "Find academic records across your library.",
                  } as Record<string, string>
                )[destination.id],
              }}
            />
          ))}
      </div>
    </section>
  );
}
