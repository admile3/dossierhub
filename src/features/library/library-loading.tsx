import { LibraryHeader } from "./library-header";
export function LibraryLoading() {
  return (
    <section
      className="library-loading ui-section"
      aria-busy="true"
      aria-label="Academic records"
    >
      <LibraryHeader disabled />
      <p role="status" className="muted-text text-sm">
        Loading your Record Library…
      </p>
      <div aria-hidden="true" className="ui-space-top grid ui-grid">
        {[0, 1, 2].map((item) => (
          <div key={item} className="surface-card">
            <div className="record-skeleton record-skeleton-title" />
            <div className="record-skeleton ui-space-top" />
            <div className="record-skeleton mt-2" />
          </div>
        ))}
      </div>
    </section>
  );
}
