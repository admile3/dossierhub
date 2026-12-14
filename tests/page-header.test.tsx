// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react";
import "@testing-library/jest-dom/vitest";
import {
  PageHeader,
  ModuleToolbar,
  PageBreadcrumbs,
} from "@/components/shared/page-header";
import { HeaderExamples } from "@/features/design-system/header-examples";
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});
it("omits optional regions without empty rows and preserves existing children as actions", () => {
  const { container } = render(
    <PageHeader title="Academic Workspaces" description="Private workspaces.">
      <button>Create</button>
    </PageHeader>,
  );
  expect(
    screen.getByRole("heading", { level: 1, name: "Academic Workspaces" }),
  ).toBeInTheDocument();
  expect(
    screen
      .getByRole("button", { name: "Create" })
      .closest(".page-header-actions"),
  ).not.toBeNull();
  expect(container.querySelector(".page-header-navigation")).toBeNull();
  expect(container.querySelector(".page-header-utilities")).toBeNull();
});
it("composes identity, breadcrumbs, navigation and utilities in logical keyboard order", () => {
  const { container } = render(
    <PageHeader
      title="Calendar"
      breadcrumbs={<nav aria-label="Breadcrumb">Home</nav>}
      navigation={
        <ModuleToolbar
          label="Date navigation"
          actions={<button>Refresh</button>}
        >
          <button>Today</button>
        </ModuleToolbar>
      }
      utilities={
        <ModuleToolbar label="Calendar filters">
          <label>
            Show
            <select>
              <option>All</option>
            </select>
          </label>
        </ModuleToolbar>
      }
    >
      <button>Add Event</button>
    </PageHeader>,
  );
  expect(
    screen.getByRole("navigation", { name: "Breadcrumb" }),
  ).toBeInTheDocument();
  expect(
    within(screen.getByRole("group", { name: "Date navigation" }))
      .getAllByRole("button")
      .map((button) => button.textContent),
  ).toEqual(["Today", "Refresh"]);
  expect(
    [...container.querySelectorAll("button,select")].map(
      (element) => element.textContent,
    ),
  ).toEqual(["Add Event", "Today", "Refresh", "All"]);
  expect(container.querySelector("header")?.children).toHaveLength(2);
  expect(
    container.querySelector("header")?.querySelector(".module-toolbar"),
  ).toBeNull();
  expect(container.querySelector(".page-header")?.children).toHaveLength(3);
});
it("demonstrates local navigation, tabs, search and actions without requests", () => {
  const fetch = vi.fn(() => {
    throw Error("No requests allowed");
  });
  vi.stubGlobal("fetch", fetch);
  render(<HeaderExamples />);
  fireEvent.click(screen.getByRole("button", { name: "Next sample month" }));
  expect(
    screen.getByRole("heading", { name: "November 2026" }),
  ).toBeInTheDocument();
  fireEvent.click(screen.getByRole("tab", { name: "Tasks" }));
  expect(screen.getByRole("tabpanel", { name: "Tasks" })).toHaveTextContent(
    "Tasks",
  );
  fireEvent.change(
    screen.getByRole("searchbox", { name: "Search sample requirements" }),
    { target: { value: "Review" } },
  );
  expect(screen.getByRole("tabpanel")).toHaveTextContent("Search: Review");
  fireEvent.click(screen.getByRole("button", { name: "Sample Add Event" }));
  expect(screen.getByRole("status")).toHaveTextContent("no event created");
  expect(fetch).not.toHaveBeenCalled();
});

it("uses the approved shared card, eyebrow and accessible real-route breadcrumbs", () => {
  render(
    <PageHeader
      title="Record Library"
      eyebrow="Academic records"
      description="Account-wide accomplishments."
      breadcrumbs={
        <PageBreadcrumbs
          items={[
            { label: "Home", href: "/dashboard" },
            { label: "Record Library" },
          ]}
        />
      }
    >
      <button>Add Record</button>
    </PageHeader>,
  );
  const card = screen
    .getByRole("button", { name: "Add Record" })
    .closest("header");
  expect(card).toHaveClass("surface-card", "page-header-card");
  expect(within(card!).getByText("Academic records")).toHaveClass(
    "page-header-eyebrow",
  );
  const breadcrumbs = screen.getByRole("navigation", { name: "Breadcrumb" });
  expect(
    within(breadcrumbs).getByRole("link", { name: "Home" }),
  ).toHaveAttribute("href", "/dashboard");
  expect(within(breadcrumbs).getByText("Record Library")).toHaveAttribute(
    "aria-current",
    "page",
  );
  expect(within(breadcrumbs).getAllByRole("listitem")).toHaveLength(2);
  expect(breadcrumbs.querySelector("svg")).toHaveAttribute(
    "aria-hidden",
    "true",
  );
});
it("retains plain presentation for callers outside this migration", () => {
  const { container } = render(
    <PageHeader title="Sign in" appearance="plain" />,
  );
  expect(container.querySelector("header")).toHaveClass("page-header-plain");
  expect(container.querySelector(".page-header-card")).toBeNull();
  expect(container.querySelector(".page-header-eyebrow")).toBeNull();
});
