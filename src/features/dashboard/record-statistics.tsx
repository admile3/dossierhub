import { BookOpen, Layers } from "lucide-react";
import { StatisticCard } from "./statistic-card";
export function RecordStatistics({
  summary,
  loading = false,
}: {
  summary: { total: number | null; active: number | null };
  loading?: boolean;
}) {
  return (
    <section
      aria-label="Account-wide record summary"
      className="dashboard-record-metrics"
    >
      {(
        [
          {
            id: "total",
            title: "Total Records",
            icon: BookOpen,
            supportingText: "Account-wide, including archived records.",
          },
          {
            id: "active",
            title: "Active Records",
            icon: Layers,
            supportingText: "Account-wide records that are not archived.",
          },
        ] as const
      ).map((item) => (
        <StatisticCard
          key={item.id}
          data={{
            ...item,
            value: summary[item.id],
            dataState: loading
              ? "loading"
              : summary[item.id] === null
                ? "unavailable"
                : "ready",
            unavailableReason:
              "Record summary unavailable. Revisit Dashboard to retry.",
          }}
        />
      ))}
    </section>
  );
}
