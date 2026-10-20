import Link from "next/link";
import { ArrowRight, type LucideIcon } from "lucide-react";
import type { CSSProperties } from "react";
import { destinations } from "@/components/shared/navigation";
import { dashboardSectionIds } from "./sections";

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
          Open workspace <ArrowRight size={18} aria-hidden="true" />
        </span>
      </div>
    </Link>
  );
}
export function Workspaces() {
  return (
    <section
      id={dashboardSectionIds.workspaces}
      className="ui-stack"
      aria-labelledby="dashboard-workspaces-title"
    >
      <div>
        <h2 id="dashboard-workspaces-title" className="text-xl font-semibold">
          Workspaces
        </h2>
        <p className="muted-text text-sm">Jump back in.</p>
      </div>
      <div className="dashboard-workspace-grid">
        {destinations.flatMap((destination) =>
          "workspace" in destination
            ? [
                <WorkspaceCard
                  key={destination.id}
                  data={{
                    id: destination.id,
                    title: destination.label,
                    href: destination.href,
                    icon: destination.icon,
                    description: destination.workspace.description,
                  }}
                />,
              ]
            : [],
        )}
      </div>
    </section>
  );
}
