// @vitest-environment jsdom
import "./helpers/native-dialog";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react";
import "@testing-library/jest-dom/vitest";
vi.mock("next/navigation", () => ({
  usePathname: () => "/dev/design-system",
  useRouter: () => ({ refresh: vi.fn() }),
}));
vi.mock("next/link", () => ({
  default: ({
    prefetch,
    ...props
  }: React.ComponentProps<"a"> & { prefetch?: boolean }) => (
    <a {...props} data-prefetch={String(prefetch)} />
  ),
}));
import { DesignSystem } from "@/features/design-system/design-system";
import { ToastProvider } from "@/components/shared/toast-provider";
import { ProgressIndicator } from "@/components/shared/visual";
const network = vi.fn(() => {
  throw Error("Playground must not make requests");
});
beforeEach(() => {
  vi.stubGlobal("fetch", network);
  network.mockClear();
  localStorage.clear();
  vi.stubGlobal("matchMedia", () => ({
    matches: false,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  }));
});
afterEach(() => {
  expect(network).not.toHaveBeenCalled();
  cleanup();
  vi.unstubAllGlobals();
});
function setup() {
  return render(
    <ToastProvider>
      <DesignSystem />
    </ToastProvider>,
  );
}
it("includes an explicitly experimental, local-only action menu comparison", () => {
  setup();
  expect(
    screen.getByRole("heading", { name: "Action menu comparison" }),
  ).toBeInTheDocument();
  expect(screen.getByText("Experimental · Base UI")).toBeInTheDocument();
  expect(
    screen.getByRole("button", { name: "Candidate sample actions" }),
  ).toBeEnabled();
  expect(
    screen.getByRole("button", { name: "Boundary sample actions" }),
  ).toBeEnabled();
});
it("uses local button feedback, pending state and disabled controls", () => {
  setup();
  fireEvent.click(screen.getByRole("button", { name: "Primary action" }));
  expect(screen.getAllByText("Sample primary action 1").length).toBeGreaterThan(
    0,
  );
  fireEvent.click(
    screen.getByRole("button", { name: "Simulate pending action" }),
  );
  expect(
    screen.getByRole("button", { name: "Sample operation pending…" }),
  ).toBeDisabled();
  fireEvent.click(
    screen.getByRole("button", { name: "Finish sample operation" }),
  );
  expect(
    screen.getByRole("button", { name: "Simulate pending action" }),
  ).toBeEnabled();
  expect(screen.getByRole("button", { name: "Disabled" })).toBeDisabled();
});
it("validates forms and updates inputs, checkboxes, switches and native radios", () => {
  setup();
  fireEvent.click(screen.getByRole("button", { name: "Submit sample form" }));
  expect(screen.getByRole("alert")).toHaveTextContent("Enter a sample title");
  fireEvent.change(screen.getByLabelText("Sample title"), {
    target: { value: "Dissertation committee" },
  });
  fireEvent.change(screen.getByLabelText("Sample priority"), {
    target: { value: "high" },
  });
  fireEvent.click(screen.getByLabelText("Sample task complete"));
  expect(screen.getByLabelText("Sample task complete")).toBeChecked();
  fireEvent.click(screen.getByRole("switch"));
  expect(screen.getByRole("switch")).not.toBeChecked();
  fireEvent.click(screen.getByRole("radio", { name: "PhD Defense" }));
  expect(screen.getByRole("radio", { name: "PhD Defense" })).toBeChecked();
  fireEvent.click(screen.getByRole("button", { name: "Submit sample form" }));
  expect(screen.queryByRole("alert")).not.toBeInTheDocument();
});
it("switches keyboard tabs and segmented filters and shows a real empty state", () => {
  setup();
  const overview = within(document.getElementById("kit-navigation")!).getByRole(
    "tab",
    { name: "Overview" },
  );
  fireEvent.keyDown(overview, { key: "End" });
  expect(screen.getByRole("tab", { name: "Layout" })).toHaveAttribute(
    "aria-selected",
    "true",
  );
  fireEvent.keyDown(screen.getByRole("radio", { name: "All" }), { key: "End" });
  expect(screen.getByRole("radio", { name: "Archived" })).toHaveAttribute(
    "aria-checked",
    "true",
  );
  const directory = document.getElementById("kit-lists")!;
  expect(
    within(directory).queryByRole("button", {
      name: /Sample published article/,
    }),
  ).not.toBeInTheDocument();
  fireEvent.change(screen.getByLabelText("Search sample records"), {
    target: { value: "no matching title" },
  });
  expect(
    within(directory).getByText("No matching sample records"),
  ).toBeVisible();
  fireEvent.change(screen.getByLabelText("Search sample records"), {
    target: { value: "" },
  });
  fireEvent.change(screen.getByLabelText("Status", { selector: "select" }), {
    target: { value: "All" },
  });
  expect(
    within(directory).getByRole("button", { name: /Sample published article/ }),
  ).toBeVisible();
  const disclosure = within(directory)
    .getByText("Sample academic records")
    .closest("details")!;
  fireEvent.click(within(disclosure).getByText("Sample academic records"));
  expect(disclosure).not.toHaveAttribute("open");
});
it("reuses native modal isolation and guards unsaved sample changes with safe confirmation", () => {
  setup();
  const trigger = screen.getByRole("button", { name: "Open sample modal" });
  trigger.focus();
  fireEvent.click(trigger);
  const dialog = screen.getByRole("dialog", { name: "Sample academic record" });
  fireEvent.change(within(dialog).getByLabelText("Sample notes"), {
    target: { value: "Keep these notes" },
  });
  fireEvent(dialog, new Event("cancel", { bubbles: true, cancelable: true }));
  expect(
    screen.getByRole("dialog", { name: "Discard sample changes?" }),
  ).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "Keep Editing" }));
  expect(screen.getByLabelText("Sample notes")).toHaveValue("Keep these notes");
  fireEvent.click(screen.getByRole("button", { name: "Save sample notes" }));
  expect(
    screen.queryByRole("dialog", { name: "Sample academic record" }),
  ).not.toBeInTheDocument();
  expect(trigger).toHaveFocus();
});
it("opens a nonmodal working panel, preserves selection, scrolls its body and restores focus", () => {
  setup();
  const trigger = screen.getByRole("button", {
    name: "Open selected working panel",
  });
  trigger.focus();
  fireEvent.click(trigger);
  const panel = screen.getByRole("complementary", {
    name: "Publish three peer-reviewed articles",
  });
  expect(
    within(panel).getByRole("heading", {
      name: "Publish three peer-reviewed articles",
    }),
  ).toHaveFocus();
  expect(
    within(panel).getByRole("heading", { name: "Tasks (3)" }),
  ).toBeVisible();
  expect(
    within(panel).getByRole("heading", { name: "Linked academic records" }),
  ).toBeVisible();
  expect(panel.querySelector(".working-panel-body")).not.toBeNull();
  fireEvent.click(
    within(panel).getByRole("button", { name: "Close working panel" }),
  );
  expect(
    screen.queryByRole("complementary", {
      name: "Publish three peer-reviewed articles",
    }),
  ).not.toBeInTheDocument();
  expect(trigger).toHaveFocus();
});
it("updates real appearance preferences and keeps shell navigation, workspace and sign out simulated", () => {
  setup();
  fireEvent.click(screen.getByText("Playground controls & component index"));
  fireEvent.change(
    screen.getByLabelText("Color theme", { selector: "select" }),
    { target: { value: "dark" } },
  );
  fireEvent.change(
    screen.getByLabelText("Display density", { selector: "select" }),
    { target: { value: "compact" } },
  );
  expect(document.documentElement).toHaveAttribute("data-theme", "dark");
  expect(document.documentElement).toHaveAttribute("data-density", "compact");
  const sidebar = within(
    screen.getByRole("complementary", { name: "Workspace sidebar" }),
  );
  const link = sidebar.getByRole("link", { name: "Record Library" });
  expect(link).toHaveAttribute("href", "#workspace");
  expect(link).toHaveAttribute("data-prefetch", "false");
  fireEvent.click(link);
  expect(link).toHaveAttribute("aria-current", "page");
  fireEvent.click(sidebar.getByRole("button", { name: "Sample Tenure" }));
  expect(
    sidebar.getByRole("button", { name: "Sample PhD Defense" }),
  ).toBeVisible();
  fireEvent.click(sidebar.getByRole("button", { name: "Profile" }));
  const profile = screen.getByRole("dialog", { name: "Profile" });
  fireEvent.click(
    within(profile).getByRole("button", { name: "Sample sign out" }),
  );
  expect(network).not.toHaveBeenCalled();
});
it("never fabricates progress for invalid values", () => {
  render(<ProgressIndicator value={120} label="Invalid sample" />);
  expect(screen.getByText("Invalid sample: unavailable")).toBeVisible();
  expect(screen.queryByRole("progressbar")).not.toBeInTheDocument();
});

it("uses the shared compact toolbar with live List/Timeline views and no submit/reset fixtures", () => {
  setup();
  const directory = document.getElementById("kit-lists")!;
  expect(
    within(directory).getByRole("search", { name: "Sample record directory" }),
  ).toBeVisible();
  expect(
    within(directory).queryByRole("button", { name: "Search samples" }),
  ).not.toBeInTheDocument();
  expect(
    within(directory).queryByRole("button", { name: "Reset filters" }),
  ).not.toBeInTheDocument();
  fireEvent.click(within(directory).getByRole("radio", { name: "Timeline" }));
  expect(
    within(directory).getByText("Sample accomplishment timeline"),
  ).toBeVisible();
  expect(within(directory).getByText("October 21, 2026")).toBeVisible();
  fireEvent.change(screen.getByLabelText("Search sample records"), {
    target: { value: "committee" },
  });
  expect(
    within(directory).getByRole("button", { name: /Sample committee service/ }),
  ).toBeVisible();
  expect(
    within(directory).queryByRole("button", {
      name: /Sample published article/,
    }),
  ).not.toBeInTheDocument();
});
it("opens desktop context by default without taking focus and preserves it through local selection", () => {
  vi.stubGlobal("matchMedia", () => ({
    matches: true,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  }));
  setup();
  const panel = screen.getByRole("complementary", {
    name: "Publish three peer-reviewed articles",
  });
  expect(
    within(panel).getByRole("heading", {
      name: "Publish three peer-reviewed articles",
    }),
  ).not.toHaveFocus();
  fireEvent.click(
    within(document.getElementById("kit-lists")!).getByRole("button", {
      name: /Sample committee service/,
    }),
  );
  expect(
    screen.getByRole("complementary", { name: "Sample committee service" }),
  ).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "Close working panel" }));
  expect(
    screen.queryByRole("complementary", { name: "Sample committee service" }),
  ).not.toBeInTheDocument();
  fireEvent.click(
    screen.getByRole("button", { name: "Open selected working panel" }),
  );
  expect(
    screen.getByRole("complementary", { name: "Sample committee service" }),
  ).toBeVisible();
});

it("demonstrates truthful shared card states without exposing stale sample metrics", () => {
  setup();
  const stats = document.getElementById("kit-statistics")!;
  fireEvent.change(screen.getByLabelText("Sample data state"), {
    target: { value: "loading" },
  });
  expect(within(stats).getAllByText("Loading summary…")).toHaveLength(4);
  expect(stats.querySelector(".statistic-value")).toBeNull();
  expect(within(stats).queryByRole("progressbar")).not.toBeInTheDocument();
  fireEvent.change(screen.getByLabelText("Sample data state"), {
    target: { value: "unavailable" },
  });
  expect(within(stats).getAllByText("Sample unavailable")).toHaveLength(4);
  fireEvent.change(screen.getByLabelText("Sample data state"), {
    target: { value: "ready" },
  });
  expect(stats.querySelectorAll(".statistic-value")).toHaveLength(4);
  expect(
    within(stats).getByRole("progressbar", {
      name: "Sample checklist completion",
    }),
  ).toHaveAttribute("aria-valuenow", "33");
});

it("toggles local requirement tasks and reveals completed tasks without fulfilling the requirement", () => {
  setup();
  fireEvent.click(
    screen.getByRole("button", {
      name: /Publish three peer-reviewed articles/,
    }),
  );
  const panel = screen.getByRole("complementary", {
    name: "Publish three peer-reviewed articles",
  });
  expect(within(panel).getByText("High Priority")).toBeVisible();
  const task = within(panel).getByRole("button", {
    name: "Complete Draft manuscript for Article 1",
  });
  fireEvent.click(task);
  expect(
    within(panel).getByRole("progressbar", { name: "Panel sample progress" }),
  ).toHaveAttribute("value", "67");
  fireEvent.click(within(panel).getByText("Completed tasks (2)"));
  const completed = within(panel).getByRole("button", {
    name: "Reopen Draft manuscript for Article 1",
  });
  expect(completed).toHaveAttribute("aria-pressed", "true");
  fireEvent.click(completed);
  expect(
    within(panel).getByRole("progressbar", { name: "Panel sample progress" }),
  ).toHaveAttribute("value", "33");
  expect(within(panel).getByText("High Priority")).toBeVisible();
  expect(within(panel).getByText("Research & Creative Activity")).toBeVisible();
});

it("demonstrates compact task editing in the shared panel with guarded Back and local saves", async () => {
  setup();
  fireEvent.click(
    screen.getByRole("button", {
      name: /Publish three peer-reviewed articles/,
    }),
  );
  fireEvent.click(
    screen.getByRole("button", { name: "Draft manuscript for Article 1" }),
  );
  const editor = screen.getByRole("complementary", {
    name: "Sample task details",
  });
  expect(document.querySelectorAll(".ui-working-panel")).toHaveLength(1);
  fireEvent.change(within(editor).getByLabelText("Sample task notes"), {
    target: { value: "Local draft notes" },
  });
  fireEvent.click(
    within(editor).getByRole("button", { name: "Back to sample requirement" }),
  );
  fireEvent.click(screen.getByRole("button", { name: "Keep Editing" }));
  expect(screen.getByLabelText("Sample task notes")).toHaveValue(
    "Local draft notes",
  );
  fireEvent.click(screen.getByRole("button", { name: "Save sample task" }));
  expect(
    await screen.findByRole("complementary", {
      name: "Publish three peer-reviewed articles",
    }),
  ).toBeVisible();
  fireEvent.click(
    screen.getByRole("button", { name: "Draft manuscript for Article 1" }),
  );
  expect(screen.getByLabelText("Sample task notes")).toHaveValue(
    "Local draft notes",
  );
  expect(network).not.toHaveBeenCalled();
});
