// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";
import { BookOpen } from "lucide-react";
import { Dashboard } from "@/features/dashboard/dashboard";
import {
  StatisticCard,
  type StatisticCardData,
} from "@/features/dashboard/statistic-card";
import { destinations } from "@/components/shared/navigation";
import { dashboardSectionIds } from "@/features/dashboard/sections";
afterEach(cleanup);
const base: StatisticCardData = {
  id: "test",
  title: "Records",
  icon: BookOpen,
  unavailableReason: "Summary unavailable.",
};
describe("dashboard information architecture", () => {
  it("renders the fixed hierarchy with real workspace destinations and no fabricated data", () => {
    render(<Dashboard displayName="Scholar" />);
    expect(
      screen.getByRole("heading", { name: "Welcome, Scholar" }),
    ).toBeInTheDocument();
    for (const id of Object.values(dashboardSectionIds))
      expect(document.getElementById(id)).toBeInTheDocument();
    expect(
      Array.from(document.querySelectorAll("section[id]")).map(
        (node) => node.id,
      ),
    ).toEqual(Object.values(dashboardSectionIds));
    for (const destination of destinations) {
      if ("workspace" in destination)
        expect(
          screen.getByRole("link", { name: destination.label }),
        ).toHaveAttribute("href", destination.href);
      else
        expect(
          screen.queryByRole("link", { name: destination.label }),
        ).not.toBeInTheDocument();
    }
    expect(
      screen.queryByRole("link", { name: "Teaching" }),
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "Add Academic Record" }),
    ).toHaveAttribute("href", "/library?action=create");
    expect(
      screen.getByRole("link", { name: "Open Record Library" }),
    ).toHaveAttribute("href", "/library");
    expect(screen.queryByRole("progressbar")).not.toBeInTheDocument();
    expect(screen.queryByText(/^\d+%?$/)).not.toBeInTheDocument();
    expect(
      screen.getByText(/activity feed is not available/),
    ).toBeInTheDocument();
    expect(screen.getByText(/No milestone calendar/)).toBeInTheDocument();
  });
});
describe("statistic cards", () => {
  it("renders verified counts, statuses and meaningfully labeled progress including zero", () => {
    render(
      <StatisticCard
        data={{
          ...base,
          value: 0,
          statusBreakdown: [{ label: "Needs attention", count: 2 }],
          completionPercentage: 40,
          progressLabel: "Verified checklist",
        }}
      />,
    );
    expect(screen.getByText("0", { exact: true })).toBeInTheDocument();
    expect(screen.getByText("Needs attention: 2")).toBeInTheDocument();
    expect(
      screen.getByRole("progressbar", { name: "Verified checklist" }),
    ).toHaveAttribute("value", "40");
  });
  it.each([undefined, null, -1, 101, Number.NaN, Infinity])(
    "omits invalid or missing progress %s",
    (completionPercentage) => {
      render(
        <StatisticCard
          data={{
            ...base,
            value: -1,
            completionPercentage,
            progressLabel: "Verified checklist",
          }}
        />,
      );
      expect(screen.queryByRole("progressbar")).not.toBeInTheDocument();
      expect(screen.getByText("Summary unavailable.")).toBeInTheDocument();
    },
  );
  it("does not derive progress from counts or show unlabeled progress", () => {
    render(
      <StatisticCard data={{ ...base, value: 20, completionPercentage: 50 }} />,
    );
    expect(screen.getByText("20")).toBeInTheDocument();
    expect(screen.queryByRole("progressbar")).not.toBeInTheDocument();
  });
  it.each(["loading", "unavailable"] as const)(
    "suppresses stale data when %s",
    (dataState) => {
      render(
        <StatisticCard
          data={{
            ...base,
            dataState,
            value: 8,
            completionPercentage: 50,
            progressLabel: "Checklist",
            statusBreakdown: [{ label: "Stale", count: 2 }],
          }}
        />,
      );
      expect(screen.queryByText("8", { exact: true })).not.toBeInTheDocument();
      expect(screen.queryByText(/Stale/)).not.toBeInTheDocument();
      expect(screen.queryByRole("progressbar")).not.toBeInTheDocument();
      expect(
        screen.getByText(
          dataState === "loading" ? "Loading summary…" : "Summary unavailable.",
        ),
      ).toBeInTheDocument();
    },
  );
});

it("composes the shared icon/value hierarchy and circular progress without inventing a count", () => {
  const { container } = render(
    <StatisticCard
      data={{
        ...base,
        value: 0,
        completionPercentage: 0,
        progressLabel: "Verified completion",
        progressPresentation: "circular",
        supportingText: "No tasks completed",
      }}
    />,
  );
  expect(screen.getByText("0", { exact: true })).toHaveClass("statistic-value");
  expect(
    screen.getByRole("progressbar", { name: "Verified completion" }),
  ).toHaveAttribute("aria-valuenow", "0");
  expect(container.querySelectorAll(".statistic-main")).toHaveLength(1);
  expect(screen.getByText("No tasks completed")).toBeVisible();
});
it.each(["loading", "unavailable"] as const)(
  "suppresses stale circular progress and supporting metrics when %s",
  (dataState) => {
    render(
      <StatisticCard
        data={{
          ...base,
          value: 9,
          dataState,
          completionPercentage: 60,
          progressLabel: "Stale progress",
          progressPresentation: "circular",
          supportingText: "Stale metric",
        }}
      />,
    );
    expect(screen.queryByRole("progressbar")).not.toBeInTheDocument();
    expect(screen.queryByText("9", { exact: true })).not.toBeInTheDocument();
    expect(screen.queryByText("Stale metric")).not.toBeInTheDocument();
  },
);
