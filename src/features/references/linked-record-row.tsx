"use client";
import { BookOpen, ChevronRight, X } from "lucide-react";
import type { ReferenceResolution } from "@/schemas/reference";
import {
  RecordCategoryBadge,
  RecordStatusBadge,
} from "@/features/library/record-detail";
/** Shared reference presentation; metadata must come from the authorized resolver/picker. */
export function LinkedRecordRow({
  resolution,
  onOpen,
  onRemove,
  disabled = false,
  removeDisabled = false,
  removeLabel,
}: {
  resolution: ReferenceResolution;
  onOpen: () => void;
  onRemove: () => void;
  disabled?: boolean;
  removeDisabled?: boolean;
  removeLabel?: string;
}) {
  const available = resolution.availability === "available";
  const title = available ? resolution.title : "Record unavailable";
  return (
    <div className="requirements-reference linked-record-row">
      <button
        type="button"
        className="requirement-reference-open"
        aria-label={title}
        disabled={disabled || !available}
        onClick={onOpen}
      >
        <BookOpen size={22} aria-hidden="true" />
        <span>
          <strong>{title}</strong>
          {available && (
            <span className="ui-inline flex flex-wrap">
              {resolution.category && (
                <RecordCategoryBadge category={resolution.category} />
              )}
              <RecordStatusBadge status={resolution.status} />
            </span>
          )}
        </span>
        <ChevronRight size={18} aria-hidden="true" />
      </button>
      <button
        type="button"
        className="workspace-icon-button"
        title="Unlink record"
        aria-label={removeLabel ?? `Unlink ${title}`}
        disabled={disabled || removeDisabled}
        onClick={onRemove}
      >
        <X size={16} aria-hidden="true" />
      </button>
    </div>
  );
}
