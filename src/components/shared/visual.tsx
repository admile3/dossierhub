"use client";
import { useId, type ReactNode } from "react";
import { ChevronRight, Search } from "lucide-react";
export type BadgeTone = "neutral" | "info" | "success" | "warning" | "danger";
export function Badge({
  children,
  tone = "neutral",
}: {
  children: ReactNode;
  tone?: BadgeTone;
}) {
  return (
    <span className={`record-badge ui-badge ui-tone-${tone}`}>{children}</span>
  );
}
/** Shared keyboard behavior, distinct tab and radio semantics. All choices stay controlled. */
function Choices({
  label,
  options,
  value,
  onChange,
  panelId,
  icons,
}: {
  label: string;
  options: readonly string[];
  value: string;
  onChange: (value: string) => void;
  panelId?: string;
  icons?: Record<string, ReactNode>;
}) {
  const id = useId();
  return (
    <div
      role={panelId ? "tablist" : "radiogroup"}
      aria-label={label}
      className={panelId ? "ui-tabs" : "ui-segmented"}
    >
      {options.map((option, index) => (
        <button
          key={option}
          type="button"
          role={panelId ? "tab" : "radio"}
          aria-selected={panelId ? option === value : undefined}
          aria-checked={!panelId ? option === value : undefined}
          aria-controls={panelId}
          id={`${id}-${index}`}
          tabIndex={option === value ? 0 : -1}
          onClick={() => onChange(option)}
          onKeyDown={(event) => {
            if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key))
              return;
            event.preventDefault();
            const next =
              event.key === "Home"
                ? 0
                : event.key === "End"
                  ? options.length - 1
                  : (index +
                      (event.key === "ArrowRight" ? 1 : -1) +
                      options.length) %
                    options.length;
            onChange(options[next]);
            document.getElementById(`${id}-${next}`)?.focus();
          }}
        >
          {icons?.[option] && (
            <span className="ui-choice-icon" aria-hidden="true">
              {icons[option]}
            </span>
          )}
          {option}
        </button>
      ))}
    </div>
  );
}
export function Tabs(props: {
  label: string;
  options: readonly string[];
  value: string;
  onChange: (value: string) => void;
  panelId: string;
}) {
  return <Choices {...props} />;
}
export function SegmentedControl(props: {
  icons?: Record<string, ReactNode>;
  label: string;
  options: readonly string[];
  value: string;
  onChange: (value: string) => void;
}) {
  return <Choices {...props} />;
}
export function ProgressIndicator({
  value,
  label,
  circular = false,
  tone = "info",
}: {
  value: number | null;
  label: string;
  circular?: boolean;
  tone?: "info" | "success";
}) {
  if (value === null || !Number.isFinite(value) || value < 0 || value > 100)
    return <span className="muted-text">{label}: unavailable</span>;
  return circular ? (
    <div
      className={`ui-progress-ring ui-tone-${tone}`}
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={value}
    >
      <svg viewBox="0 0 40 40" aria-hidden="true">
        <circle className="ui-progress-track" cx="20" cy="20" r="16" />
        <circle
          cx="20"
          cy="20"
          r="16"
          pathLength="100"
          strokeDasharray={`${value} 100`}
          transform="rotate(-90 20 20)"
        />
      </svg>
      <strong>{value}%</strong>
    </div>
  ) : (
    <div className={`ui-progress ui-tone-${tone}`}>
      <progress value={value} max={100} aria-label={label} />
      <span>{value}%</span>
    </div>
  );
}
export function SearchField({
  label,
  value,
  onChange,
  placeholder,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
}) {
  return (
    <label className="form-field ui-search">
      <span>{label}</span>
      <span className="ui-search-input">
        <Search size={18} aria-hidden="true" />
        <input
          type="search"
          maxLength={300}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          placeholder={placeholder}
        />
      </span>
    </label>
  );
}
export function SelectableRow({
  title,
  disabled = false,
  description,
  icon,
  selected,
  onSelect,
  children,
}: {
  title: string;
  disabled?: boolean;
  description?: string;
  icon?: ReactNode;
  selected: boolean;
  onSelect: () => void;
  children?: ReactNode;
}) {
  return (
    <button
      type="button"
      className="ui-selectable-row"
      aria-pressed={selected}
      onClick={onSelect}
      disabled={disabled}
    >
      {icon && (
        <span className="ui-icon-disc" aria-hidden="true">
          {icon}
        </span>
      )}
      <span className="ui-row-copy">
        <strong>{title}</strong>
        {description && <small>{description}</small>}
      </span>
      {children}
      <ChevronRight size={18} aria-hidden="true" />
    </button>
  );
}
export function ExpandableGroup({
  initialOpen = true,
  title,
  icon,
  summaryContent,
  description,
  children,
}: {
  title: string;
  initialOpen?: boolean;
  icon?: ReactNode;
  summaryContent?: ReactNode;
  description?: string;
  children: ReactNode;
}) {
  return (
    <details className="ui-expandable-group" open={initialOpen}>
      <summary>
        {icon && (
          <span className="ui-icon-disc" aria-hidden="true">
            {icon}
          </span>
        )}
        <span>
          <strong>{title}</strong>
          {description && <small>{description}</small>}
        </span>
        {summaryContent}
      </summary>
      <div>{children}</div>
    </details>
  );
}

/** Directory composition only: callers keep their existing search/submit semantics. */
export function DirectoryToolbar({
  label,
  search,
  filters,
  viewControl,
}: {
  label: string;
  search: ReactNode;
  filters: ReactNode;
  viewControl?: ReactNode;
}) {
  return (
    <div role="search" aria-label={label} className="ui-directory-toolbar">
      <div className="ui-toolbar-search">{search}</div>
      <div className="ui-toolbar-filters">{filters}</div>
      {viewControl && <div className="ui-toolbar-view">{viewControl}</div>}
    </div>
  );
}
