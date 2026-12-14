import Link from "next/link";
import { ChevronRight } from "lucide-react";
import type { ReactNode } from "react";
type PageHeaderProps = {
  title: string;
  eyebrow?: string;
  appearance?: "card" | "plain";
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
  eyebrow,
  appearance = "card",
  headingLevel = 1,
  description,
  breadcrumbs,
  children,
  navigation,
  utilities,
}: PageHeaderProps) {
  const Heading = `h${headingLevel}` as "h1" | "h2" | "h3";
  return (
    <div className="page-header">
      <header
        className={
          appearance === "card"
            ? "surface-card page-header-card"
            : "page-header-plain border-b pb-6"
        }
        style={
          appearance === "plain" ? { borderColor: "var(--border)" } : undefined
        }
      >
        {breadcrumbs}
        <div className="page-header-identity flex flex-wrap items-start justify-between gap-4">
          <div className="page-header-copy">
            {eyebrow && <p className="page-header-eyebrow">{eyebrow}</p>}
            <Heading className="text-3xl font-semibold tracking-tight">
              {title}
            </Heading>
            {description && (
              <p className="page-header-description muted-text mt-2 max-w-2xl text-sm">
                {description}
              </p>
            )}
          </div>
          {children && <div className="page-header-actions">{children}</div>}
        </div>
      </header>
      {navigation && <div className="page-header-navigation">{navigation}</div>}
      {utilities && <div className="page-header-utilities">{utilities}</div>}
    </div>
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

/** Real module routes or local showcase anchors; the final item describes current context. */
export function PageBreadcrumbs({
  items,
  label = "Breadcrumb",
}: {
  items: readonly { label: string; href?: string }[];
  label?: string;
}) {
  return (
    <nav className="page-breadcrumbs" aria-label={label}>
      <ol>
        {items.map((item, index) => (
          <li key={`${index}:${item.label}`}>
            {index > 0 && <ChevronRight size={14} aria-hidden="true" />}
            {item.href ? (
              <Link
                href={item.href}
                aria-current={index === items.length - 1 ? "page" : undefined}
              >
                {item.label}
              </Link>
            ) : (
              <span
                aria-current={index === items.length - 1 ? "page" : undefined}
              >
                {item.label}
              </span>
            )}
          </li>
        ))}
      </ol>
    </nav>
  );
}
