import { CheckCircle2, Circle, ChevronRight } from "lucide-react";
import type { ReactNode } from "react";

/** Presentation only: callers own completion, navigation and permitted actions. */
export function TaskRow({
  title,
  description,
  metadata,
  complete,
  disabled,
  onToggle,
  onOpen,
  status,
  actions,
}: {
  title: string;
  description?: string;
  metadata?: string;
  complete: boolean;
  disabled?: boolean;
  onToggle?: () => void;
  onOpen?: () => void;
  status: ReactNode;
  actions?: ReactNode;
}) {
  const Icon = complete ? CheckCircle2 : Circle;
  const content = (
    <>
      <strong>{title}</strong>
      {metadata && <small>{metadata}</small>}
      {description && <p>{description}</p>}
    </>
  );
  return (
    <div className="shared-task-row">
      {onToggle ? (
        <button
          className="workspace-icon-button"
          aria-pressed={complete}
          aria-label={`${complete ? "Reopen" : "Complete"} ${title}`}
          disabled={disabled}
          onClick={onToggle}
        >
          <Icon
            size={22}
            aria-hidden="true"
            className={complete ? "requirement-complete" : "muted-text"}
          />
        </button>
      ) : (
        <Icon
          size={22}
          aria-hidden="true"
          className={complete ? "requirement-complete" : "muted-text"}
        />
      )}
      {onOpen ? (
        <button
          className="shared-task-copy"
          disabled={disabled}
          onClick={onOpen}
        >
          {content}
        </button>
      ) : (
        <div className="shared-task-copy">{content}</div>
      )}
      <div className="shared-task-state">
        {status}
        {actions}
        {onOpen && <ChevronRight size={18} aria-hidden="true" />}
      </div>
    </div>
  );
}
