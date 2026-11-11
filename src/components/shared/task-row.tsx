import { CheckCircle2, Circle } from "lucide-react";
import type { ReactNode } from "react";

/** Presentation only: callers own completion, navigation and permitted actions. */
export function TaskRow({
  title,
  metadata,
  complete,
  disabled,
  completionDisabled,
  onToggle,
  onOpen,
  status,
  actions,
  priority,
  id,
}: {
  title: string;
  metadata?: string;
  complete: boolean;
  disabled?: boolean;
  completionDisabled?: boolean;
  onToggle?: () => void;
  onOpen?: () => void;
  status: ReactNode;
  actions?: ReactNode;
  priority: ReactNode;
  id?: string;
}) {
  const Icon = complete ? CheckCircle2 : Circle;
  return (
    <div className="shared-task-row" id={id}>
      {onToggle ? (
        <button
          type="button"
          className="workspace-icon-button"
          aria-pressed={complete}
          aria-label={`${complete ? "Reopen" : "Complete"} ${title}`}
          disabled={disabled || completionDisabled}
          onClick={onToggle}
        >
          <Icon
            size={22}
            aria-hidden="true"
            className={complete ? "shared-task-complete" : "muted-text"}
          />
        </button>
      ) : (
        <Icon
          size={22}
          aria-hidden="true"
          className={complete ? "shared-task-complete" : "muted-text"}
        />
      )}
      <div className="shared-task-copy">
        {onOpen ? (
          <button
            type="button"
            className="shared-task-title"
            disabled={disabled}
            onClick={onOpen}
            aria-label={title}
          >
            <strong>{title}</strong>
            {metadata && <small>{metadata}</small>}
          </button>
        ) : (
          <div>
            <strong>{title}</strong>
            {metadata && <small>{metadata}</small>}
          </div>
        )}
        <div className="shared-task-badges">
          {priority}
          {status}
        </div>
      </div>
      {actions && <div className="shared-task-actions">{actions}</div>}
    </div>
  );
}
