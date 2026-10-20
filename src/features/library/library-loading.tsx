export function LibraryLoading() {
  return (
    <section
      className="library-loading mt-8"
      aria-busy="true"
      aria-label="Academic records"
    >
      <p role="status" className="muted-text text-sm">
        Loading your academic records…
      </p>
      <div aria-hidden="true" className="mt-4 grid gap-4">
        {[0, 1, 2].map((item) => (
          <div key={item} className="surface-card">
            <div className="record-skeleton record-skeleton-title" />
            <div className="record-skeleton mt-4" />
            <div className="record-skeleton mt-2" />
          </div>
        ))}
      </div>
    </section>
  );
}
