import { BookOpen, CircleCheck, Paperclip } from "lucide-react";
export type LibrarySummary = { total: number | null; active: number | null };
export function LibrarySummaryCards({
  summary,
}: {
  summary: LibrarySummary | null;
}) {
  return (
    <section className="library-summary" aria-label="Library summary">
      {(
        [
          {
            label: "Total Records",
            value: summary?.total,
            icon: BookOpen,
            note: "Active and archived records",
          },
          {
            label: "Active Records",
            value: summary?.active,
            icon: CircleCheck,
            note: "Current academic records",
          },
          {
            label: "Supporting Documents",
            value: null,
            icon: Paperclip,
            note: "Account-wide count not yet available",
          },
        ] as const
      ).map(({ label, value, icon: Icon, note }) => (
        <div className="surface-card library-summary-card" key={label}>
          <Icon size={21} aria-hidden="true" />
          <div>
            <h2>{label}</h2>
            <p className="library-summary-number">
              {value === null || value === undefined
                ? "Unavailable"
                : value.toLocaleString("en")}
            </p>
            <p className="muted-text text-sm">{note}</p>
          </div>
        </div>
      ))}
    </section>
  );
}
