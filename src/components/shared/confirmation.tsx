"use client";
/** Rendered inside the owning modal, never as a competing focus trap. */
export type Confirmation = {
  title: string;
  description: string;
  confirmLabel: string;
  cancelLabel: string;
  onConfirm: () => void;
  onCancel: () => void;
};
export function ConfirmationContent({ value }: { value: Confirmation }) {
  return (
    <section className="app-confirmation">
      <h2 id="app-confirmation-title" className="record-title" tabIndex={-1}>
        {value.title}
      </h2>
      <p id="app-confirmation-description">{value.description}</p>
      <div className="confirmation-actions">
        <button
          type="button"
          className="button button-secondary"
          onClick={value.onCancel}
        >
          {value.cancelLabel}
        </button>
        <button
          type="button"
          className="button confirmation-danger"
          onClick={value.onConfirm}
        >
          {value.confirmLabel}
        </button>
      </div>
    </section>
  );
}
