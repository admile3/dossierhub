// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";
import { Dashboard } from "@/features/dashboard/dashboard";
import {
  CategoryCard,
  type CategoryCardData,
} from "@/features/dashboard/category-card";
import { dashboardCategories } from "@/features/dashboard/categories";
import { recordCategories } from "@/schemas/record";
import { dashboardSectionIds } from "@/features/dashboard/sections";
afterEach(cleanup);
const base: CategoryCardData = dashboardCategories[0];
describe("modular dashboard", () => {
  it("renders all eight exact categories with scoped Library links and no invented metrics", () => {
    render(<Dashboard displayName="Scholar" />);
    expect(
      screen.getByRole("heading", { name: "Welcome, Scholar" }),
    ).toBeInTheDocument();
    expect(Object.keys(recordCategories)).toHaveLength(8);
    for (const [category, title] of Object.entries(recordCategories)) {
      expect(screen.getByRole("link", { name: title })).toHaveAttribute(
        "href",
        `/library?category=${category}`,
      );
    }
    expect(
      screen.getByRole("link", { name: "Add Academic Record" }),
    ).toHaveAttribute("href", "/library?action=create");
    expect(
      screen.getByRole("link", { name: "Open Record Library" }),
    ).toHaveAttribute("href", "/library");
    expect(screen.queryByRole("progressbar")).not.toBeInTheDocument();
    expect(
      screen.queryByText("Records", { exact: true }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByText("Supporting documents", { exact: true }),
    ).not.toBeInTheDocument();
    expect(screen.queryByText(/\d+%/)).not.toBeInTheDocument();
    for (const id of Object.values(dashboardSectionIds))
      expect(document.getElementById(id)).toBeInTheDocument();
  });
  it("can dismiss guidance without persisting layout preferences and restores useful focus", () => {
    render(<Dashboard displayName={null} />);
    fireEvent.click(
      screen.getByRole("button", { name: "Dismiss getting started" }),
    );
    expect(
      document.getElementById(dashboardSectionIds.gettingStarted),
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: "Academic categories" }),
    ).toHaveFocus();
    expect(screen.getByRole("link", { name: "Teaching" })).toBeInTheDocument();
  });
});
describe("data-ready category card", () => {
  it("renders only supplied, valid metrics, statuses, and labeled progress", () => {
    render(
      <CategoryCard
        data={{
          ...base,
          recordCount: 7,
          supportingDocumentCount: 0,
          statusBreakdown: [{ label: "Needs attention", count: 2 }],
          completionPercentage: 40,
          progressLabel: "Verified departmental checklist",
        }}
      />,
    );
    expect(screen.getByText("Records")).toBeInTheDocument();
    expect(screen.getByText("7", { exact: true })).toBeInTheDocument();
    expect(screen.getByText("0", { exact: true })).toBeInTheDocument();
    expect(screen.getByText("Needs attention: 2")).toBeInTheDocument();
    expect(
      screen.getByRole("progressbar", {
        name: "Verified departmental checklist",
      }),
    ).toHaveAttribute("value", "40");
  });
  it.each([undefined, null, -1, 101, Number.NaN, Infinity])(
    "omits missing or invalid progress %s",
    (completionPercentage) => {
      render(
        <CategoryCard
          data={{
            ...base,
            recordCount: -1,
            supportingDocumentCount: Number.NaN,
            completionPercentage,
            progressLabel: "Verified checklist",
          }}
        />,
      );
      expect(screen.queryByRole("progressbar")).not.toBeInTheDocument();
      expect(
        screen.queryByText("Records", { exact: true }),
      ).not.toBeInTheDocument();
      expect(
        screen.queryByText("Supporting documents", { exact: true }),
      ).not.toBeInTheDocument();
    },
  );

  it("does not infer completion from populated record or document counts", () => {
    render(
      <CategoryCard
        data={{ ...base, recordCount: 20, supportingDocumentCount: 12 }}
      />,
    );
    expect(screen.getByText("20")).toBeInTheDocument();
    expect(screen.queryByRole("progressbar")).not.toBeInTheDocument();
    expect(screen.queryByText(/\d+%/)).not.toBeInTheDocument();
  });
  it("requires a meaningful progress label and accepts explicitly supplied zero progress", () => {
    const view = render(
      <CategoryCard data={{ ...base, completionPercentage: 50 }} />,
    );
    expect(screen.queryByRole("progressbar")).not.toBeInTheDocument();
    view.rerender(
      <CategoryCard
        data={{
          ...base,
          completionPercentage: 0,
          progressLabel: "Verified checklist",
        }}
      />,
    );
    expect(screen.getByRole("progressbar")).toHaveAttribute("value", "0");
  });
  it.each(["loading", "unavailable"] as const)(
    "keeps navigation available when data is %s without presenting stale metrics",
    (dataState) => {
      render(
        <CategoryCard
          data={{
            ...base,
            dataState,
            recordCount: 8,
            completionPercentage: 50,
            progressLabel: "Verified checklist",
          }}
        />,
      );
      expect(screen.getByRole("link", { name: "Teaching" })).toHaveAttribute(
        "href",
        "/library?category=teaching",
      );
      expect(screen.queryByText("8", { exact: true })).not.toBeInTheDocument();
      expect(screen.queryByRole("progressbar")).not.toBeInTheDocument();
      expect(
        screen.getByText(
          dataState === "loading"
            ? "Loading category summary…"
            : "Category summary unavailable.",
        ),
      ).toBeInTheDocument();
    },
  );
});
