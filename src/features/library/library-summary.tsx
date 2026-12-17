export type LibrarySummary = { total: number | null; active: number | null };
export function LibrarySummaryCards({
  summary,
}: {
  summary: LibrarySummary | null;
}) {
  return (
    <section className="archive-counts" aria-label="Library summary">
      {(["active", "total"] as const).map((key) => (
        <span key={key}>
          <strong>
            {summary?.[key] == null ? (
              <span role="img" aria-label="Count unavailable">
                —
              </span>
            ) : (
              summary[key].toLocaleString("en")
            )}
          </strong>{" "}
          {key}
        </span>
      ))}
    </section>
  );
}
