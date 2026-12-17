"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { CalendarDays } from "lucide-react";
import {
  dashboardFailureMessage,
  type DashboardReadFailure,
} from "@/lib/data/dashboard-error";
import { StatisticCard } from "./statistic-card";
export function UpcomingEvents() {
  const [data, setData] = useState<{
    count: number | null;
    failure?: DashboardReadFailure;
  } | null>(null);
  useEffect(() => {
    const abort = new AbortController();
    const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    void fetch(`/api/calendar/summary?${new URLSearchParams({ timeZone })}`, {
      cache: "no-store",
      credentials: "same-origin",
      signal: abort.signal,
    })
      .then(async (response) => {
        if (!response.ok) throw Error();
        return response.json();
      })
      .then((value) => {
        if (!abort.signal.aborted) setData(value);
      })
      .catch(() => {
        if (!abort.signal.aborted) setData({ count: null });
      });
    return () => abort.abort();
  }, []);
  return (
    <section className="campus-events">
      <div className="dashboard-widget-header">
        <h2>Calendar</h2>
        <Link href="/calendar" prefetch={false} aria-label="Calendar">
          View calendar
        </Link>
      </div>
      <StatisticCard
        data={{
          id: "upcoming-events",
          title: "Upcoming Events",
          icon: CalendarDays,
          value: data?.count,
          dataState: !data
            ? "loading"
            : data.count === null
              ? "unavailable"
              : "ready",
          unavailableReason: `Event summary unavailable. ${data?.failure ? dashboardFailureMessage(data.failure) : "Revisit Dashboard to retry."}`,
          supportingText: "Next 30 days",
        }}
      />
    </section>
  );
}
