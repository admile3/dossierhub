"use client";
import { useRef, useState } from "react";
import { ReferencePicker } from "./reference-picker";
import { ReferenceLink } from "./reference-link";
import type { AvailableReference } from "@/schemas/reference";

/** Small Library integration; selection is transient, never a saved relationship. */
export function OpenReference() {
  const [open, setOpen] = useState(false);
  const [selected, setSelected] = useState<AvailableReference | null>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  return (
    <div className="grid ui-grid min-w-0">
      <div>
        <button
          ref={trigger}
          type="button"
          className="button button-secondary"
          aria-expanded={open}
          onClick={() => {
            setSelected(null);
            setOpen(!open);
          }}
        >
          Find a Record or Document
        </button>
      </div>
      <p className="muted-text text-sm">
        Find and open an existing academic record or supporting document in your
        library.
      </p>
      {open && (
        <ReferencePicker
          onCancel={() => {
            setOpen(false);
            trigger.current?.focus();
          }}
          onSelect={(_ref, summary) => {
            setSelected(summary);
            setOpen(false);
            trigger.current?.focus();
          }}
        />
      )}
      {selected && (
        <p className="surface-card text-sm">
          Open selected item: <ReferenceLink resolution={selected} />
        </p>
      )}
    </div>
  );
}
