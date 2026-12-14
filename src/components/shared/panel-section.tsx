import { useId, type ReactNode } from "react";

/** Presentation only: callers own data, permissions, actions and editing state. */
export function PanelSection({
  title,
  titleId,
  description,
  count,
  action,
  children,
}: {
  title: string;
  titleId?: string;
  description?: string;
  count?: number | string;
  action?: ReactNode;
  children: ReactNode;
}) {
  const id = useId();
  const headingId = titleId ?? id;
  return (
    <section className="ui-panel-section" aria-labelledby={headingId}>
      <header className="ui-panel-section-header">
        <div className="ui-panel-section-title">
          <h3 id={headingId}>{title}</h3>
          {count !== undefined && (
            <span className="record-badge ui-badge ui-tone-neutral">
              {count}
            </span>
          )}
        </div>
        {action && <div className="ui-panel-section-actions">{action}</div>}
      </header>
      {description && <p className="muted-text text-sm">{description}</p>}
      {children}
    </section>
  );
}

export function PanelEmptyState({
  title,
  description,
}: {
  title: string;
  description: string;
}) {
  return (
    <div className="ui-panel-empty">
      <strong>{title}</strong>
      <p className="muted-text text-sm">{description}</p>
    </div>
  );
}
