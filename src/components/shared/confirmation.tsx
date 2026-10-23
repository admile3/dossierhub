"use client";
/** Rendered inside the owning modal, never as a competing focus trap. */
export type Confirmation = {
  kind?: "unsaved";
  busy?: boolean;
  error?: string;
  onSave?: () => void;
  title: string;
  description: string;
  confirmLabel: string;
  cancelLabel: string;
  onConfirm: () => void;
  onCancel: () => void;
};
export function ConfirmationContent({ value }: { value: Confirmation }) {
  return (
    <section className="app-confirmation" aria-busy={!!value.busy}>
      <h2 id="app-confirmation-title" className="record-title" tabIndex={-1}>
        {value.title}
      </h2>
      <p id="app-confirmation-description">{value.description}</p>
      {value.busy && <p role="status">Saving your changes…</p>}
      {value.error && (
        <p role="alert" className="auth-error">
          {value.error}
        </p>
      )}
      <div className="confirmation-actions">
        <button
          type="button"
          className="button button-secondary"
          disabled={value.busy}
          onClick={value.onCancel}
        >
          {value.cancelLabel}
        </button>
        <button
          type="button"
          className="button button-danger confirmation-danger"
          disabled={value.busy}
          onClick={value.onConfirm}
        >
          {value.confirmLabel}
        </button>
        {value.onSave && (
          <button
            type="button"
            className="button"
            disabled={value.busy}
            onClick={value.onSave}
          >
            {value.busy ? "Saving…" : "Save & Exit"}
          </button>
        )}
      </div>
    </section>
  );
}
