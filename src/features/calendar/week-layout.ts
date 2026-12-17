import type { DisplayCalendarEntry } from "./calendar-grid";

/** Format known internal date labels only; custom display labels remain intact. */
export function calendarDisplayLabel(label: string, compact = false) {
  const match = /^(Record )?(accomplishment|start|end)$/i.exec(label);
  if (!match) return label;
  const word = match[2][0].toUpperCase() + match[2].slice(1).toLowerCase();
  return `${!compact && match[1] ? "Record " : ""}${word}`;
}
export type WeekSegment = {
  entry: DisplayCalendarEntry;
  start: number;
  end: number;
  lane: number;
  continuesBefore: boolean;
  continuesAfter: boolean;
};
/** Two visible lanes; hidden entries still contribute once to each day's overflow. */
export function calendarWeeks(
  days: string[],
  byDay: Map<string, DisplayCalendarEntry[]>,
) {
  const preferred = new Map<string, number>();
  return Array.from({ length: days.length / 7 }, (_, week) => {
    const dates = days.slice(week * 7, week * 7 + 7);
    const candidates: Omit<WeekSegment, "lane">[] = [];
    const spans = new Map<
      string,
      { entry: DisplayCalendarEntry; start: number; end: number }
    >();
    dates.forEach((date, column) => {
      for (const entry of byDay.get(date) ?? []) {
        if (
          entry.kind === "native" &&
          entry.eventId &&
          entry.spanStart &&
          entry.spanEnd &&
          entry.spanStart < entry.spanEnd
        ) {
          const span = spans.get(entry.eventId);
          if (span) span.end = column;
          else spans.set(entry.eventId, { entry, start: column, end: column });
        } else
          candidates.push({
            entry,
            start: column,
            end: column,
            continuesBefore: false,
            continuesAfter: false,
          });
      }
    });
    for (const span of spans.values())
      candidates.push({
        ...span,
        continuesBefore: span.entry.spanStart! < dates[span.start],
        continuesAfter: span.entry.spanEnd! > dates[span.end],
      });
    candidates.sort((a, b) => {
      const aSpan = !!a.entry.spanStart && a.entry.spanStart < a.entry.spanEnd!;
      const bSpan = !!b.entry.spanStart && b.entry.spanStart < b.entry.spanEnd!;
      return (
        Number(bSpan) - Number(aSpan) ||
        (a.entry.spanStart ?? dates[a.start]).localeCompare(
          b.entry.spanStart ?? dates[b.start],
        ) ||
        a.start - b.start ||
        b.end - a.end ||
        (a.entry.startTime ?? "24:00").localeCompare(
          b.entry.startTime ?? "24:00",
        ) ||
        a.entry.title.localeCompare(b.entry.title) ||
        a.entry.id.localeCompare(b.entry.id)
      );
    });
    const occupied: boolean[][] = [];
    const segments = candidates.map((candidate) => {
      const fits = (lane: number) =>
        !occupied[lane]
          ?.slice(candidate.start, candidate.end + 1)
          .some(Boolean);
      const previous = candidate.entry.eventId
        ? preferred.get(candidate.entry.eventId)
        : undefined;
      let lane =
        previous !== undefined && previous < 2 && fits(previous) ? previous : 0;
      while (!fits(lane)) lane++;
      occupied[lane] ??= Array(7).fill(false);
      for (let column = candidate.start; column <= candidate.end; column++)
        occupied[lane][column] = true;
      if (
        candidate.entry.eventId &&
        candidate.entry.spanStart !== candidate.entry.spanEnd
      )
        preferred.set(candidate.entry.eventId, lane);
      return { ...candidate, lane };
    });
    const hidden = dates.map(
      (date, column) =>
        (byDay.get(date)?.length ?? 0) -
        segments.filter(
          (segment) =>
            segment.lane < 2 &&
            segment.start <= column &&
            segment.end >= column,
        ).length,
    );
    return { dates, segments, hidden };
  });
}
