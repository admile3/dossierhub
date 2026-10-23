import type { ReactNode } from "react";
type PageHeaderProps = {
  title: string;
  headingLevel?: 1 | 2 | 3;
  description?: string;
  breadcrumbs?: ReactNode;
  children?: ReactNode;
  navigation?: ReactNode;
  utilities?: ReactNode;
};
/** Identity plus optional composed regions; modules own their controls and behavior. */
export function PageHeader({
  title,
  headingLevel = 1,
  description,
  breadcrumbs,
  children,
  navigation,
  utilities,
}: PageHeaderProps) {
  const Heading = `h${headingLevel}` as "h1" | "h2" | "h3";
  return (
    <header
      className={`page-header border-b pb-6${navigation || utilities ? " has-regions" : ""}`}
      style={{ borderColor: "var(--border)" }}
    >
      <div className="page-header-identity flex flex-wrap items-start justify-between gap-4">
        <div className="page-header-copy">
          {breadcrumbs}
          <Heading className="text-3xl font-semibold tracking-tight">
            {title}
          </Heading>
          {description && (
            <p
              className="mt-2 max-w-2xl text-sm"
              style={{ color: "var(--muted)" }}
            >
              {description}
            </p>
          )}
        </div>
        {children && <div className="page-header-actions">{children}</div>}
      </div>
      {navigation && <div className="page-header-navigation">{navigation}</div>}
      {utilities && <div className="page-header-utilities">{utilities}</div>}
    </header>
  );
}
/** A light alignment primitive, not a toolbar widget with custom keyboard semantics. */
export function ModuleToolbar({
  label,
  children,
  actions,
}: {
  label: string;
  children: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <div className="module-toolbar" role="group" aria-label={label}>
      <div className="module-toolbar-main">{children}</div>
      {actions && <div className="module-toolbar-actions">{actions}</div>}
    </div>
  );
}
