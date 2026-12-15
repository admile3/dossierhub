// @vitest-environment jsdom
import "./helpers/native-dialog";
import { afterEach, expect, it, vi } from "vitest";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import "@testing-library/jest-dom/vitest";
import { Library } from "@/features/library/library";
import { modalURL, navigationFromURL } from "@/features/library/modal-history";
import type { AcademicRecord } from "@/schemas/record";
const record: AcademicRecord = {
  id: "A".repeat(20),
  ownerUid: "owner",
  schemaVersion: 1,
  category: "research",
  status: "active",
  title: "Research paper",
  accomplishmentDate: "2026-10-20",
  description: "Study",
  organization: "University",
  startDate: "",
  endDate: "",
  collaborators: [],
  tags: [],
  externalUrl: "",
  createdAt: "2026-10-20T10:00:00Z",
  updatedAt: "2026-10-20T10:00:00Z",
};
const response = (data: unknown) => ({ ok: true, json: async () => data });
function mount() {
  const fetcher = vi.fn(async (url: string) =>
    response(
      url.endsWith("/attachments")
        ? { attachments: [], nextCursor: null }
        : url.includes("/summary")
          ? { total: 104, active: 83 }
          : url.includes("?")
            ? { records: [record], nextCursor: null }
            : record,
    ),
  );
  vi.stubGlobal("fetch", fetcher);
  render(
    <Library
      initialPage={{ records: [record], nextCursor: null }}
      initialSummary={{ total: 103, active: 82 }}
    />,
  );
  return fetcher;
}
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});
it("places Add in the module header, shows authorized global counts, and keeps the demo picker out of the module", () => {
  mount();
  const summary = screen.getByRole("region", { name: "Library summary" });
  expect(within(summary).getByText("103")).toBeInTheDocument();
  expect(within(summary).getByText("82")).toBeInTheDocument();
  expect(
    within(summary).queryByText("Supporting Documents"),
  ).not.toBeInTheDocument();
  expect(
    screen.getByRole("button", { name: "Add Record" }).closest("header"),
  ).toHaveClass("page-header-card");
  expect(
    within(screen.getByRole("navigation", { name: "Breadcrumb" })).getByRole(
      "link",
      { name: "Home" },
    ),
  ).toHaveAttribute("href", "/dashboard");
  expect(
    screen.queryByText("Find a Record or Document"),
  ).not.toBeInTheDocument();
});
it("protects dirty forms on close and Escape, preserves unrelated URL state, and restores focus after confirmed discard", () => {
  window.history.replaceState(
    {},
    "",
    "/library?category=research&source=dashboard#records",
  );
  mount();
  const add = screen.getByRole("button", { name: "Add Record" });
  add.focus();
  fireEvent.click(add);
  expect(
    screen.getByRole("complementary", { name: "Add academic record" }),
  ).toBeInTheDocument();
  expect(document.body.style.overflow).not.toBe("hidden");
  fireEvent.change(screen.getByLabelText("Title (required)"), {
    target: { value: "Unsaved" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Close working panel" }));
  const confirmation = screen.getByRole("dialog", {
    name: "Save your changes?",
  });
  fireEvent(confirmation, new Event("cancel", { cancelable: true }));
  expect(screen.getByLabelText("Title (required)")).toHaveValue("Unsaved");
  fireEvent.click(screen.getByRole("button", { name: "Close working panel" }));
  fireEvent.click(screen.getByRole("button", { name: "Discard Changes" }));
  expect(screen.queryByRole("complementary")).not.toBeInTheDocument();
  expect(location.search).toBe("?category=research&source=dashboard");
  expect(location.hash).toBe("#records");
  expect(add).toHaveFocus();
  expect(document.body.style.overflow).toBe("");
});
it("blocks dismissal during a save, then switches to the saved record without recreating its parent", async () => {
  let release!: (value: ReturnType<typeof response>) => void;
  const fetcher = mount();
  fetcher.mockImplementationOnce(
    () =>
      new Promise((resolve) => {
        release = resolve;
      }),
  );
  fireEvent.click(screen.getByRole("button", { name: "Add Record" }));
  fireEvent.change(screen.getByLabelText("Title (required)"), {
    target: { value: "Research paper" },
  });
  fireEvent.change(screen.getByLabelText("Accomplishment date (required)"), {
    target: { value: record.accomplishmentDate },
  });
  fireEvent.click(screen.getByRole("button", { name: "Save record" }));
  expect(
    screen.getByRole("button", { name: "Close working panel" }),
  ).toBeDisabled();
  expect(screen.getByRole("complementary")).toBeInTheDocument();
  await act(async () => release(response({ id: record.id })));
  await screen.findByRole("complementary", { name: record.title });
  expect(location.search).toBe(`?record=${record.id}`);
  expect(
    fetcher.mock.calls.filter(([url]) => url === "/api/academic-records"),
  ).toHaveLength(1);
});
it("uses browser Back/Forward to close and reopen the authorized record panel", async () => {
  mount();
  fireEvent.click(screen.getByRole("button", { name: record.title }));
  await screen.findByRole("complementary", { name: record.title });
  await act(async () => window.history.back());
  await waitFor(() =>
    expect(screen.queryByRole("complementary")).not.toBeInTheDocument(),
  );
  await act(async () => window.history.forward());
  await screen.findByRole("complementary", { name: record.title });
});
it("keeps selected document files on a rejected panel dismissal", async () => {
  mount();
  fireEvent.click(screen.getByRole("button", { name: record.title }));
  await screen.findByRole("complementary", { name: record.title });
  fireEvent.click(screen.getByRole("tab", { name: "Attachments" }));
  await waitFor(() =>
    expect(screen.getByRole("button", { name: "Browse Files" })).toBeEnabled(),
  );
  fireEvent.change(screen.getByLabelText("Choose supporting documents"), {
    target: { files: [new File(["pdf"], "evidence.pdf")] },
  });
  fireEvent.click(screen.getByRole("button", { name: "Close working panel" }));
  fireEvent.click(screen.getByRole("button", { name: "Keep Editing" }));
  expect(
    screen.getByRole("button", { name: "Remove evidence.pdf" }),
  ).toBeInTheDocument();
});
it("cleans only modal URL fields, preserving category, unrelated state and fragments; rejects malformed history targets", () => {
  expect(
    modalURL(
      `/library?category=teaching&record=${record.id}&attachment=${"b".repeat(32)}&source=dashboard#records`,
      null,
    ),
  ).toBe("/library?category=teaching&source=dashboard#records");
  expect(navigationFromURL("/library?record=invalid").invalidTarget).toBe(true);
  expect(
    navigationFromURL(`/library?record=${record.id}&record=${record.id}`)
      .invalidTarget,
  ).toBe(true);
});
it("cancels Back navigation without losing the draft, then allows a confirmed Back", async () => {
  mount();
  fireEvent.click(screen.getByRole("button", { name: "Add Record" }));
  fireEvent.change(screen.getByLabelText("Title (required)"), {
    target: { value: "Keep this draft" },
  });
  await act(async () => window.history.back());
  await screen.findByRole("dialog", { name: "Save your changes?" });
  fireEvent.click(screen.getByRole("button", { name: "Keep Editing" }));
  await waitFor(() => expect(location.search).toBe("?action=create"));
  expect(screen.getByLabelText("Title (required)")).toHaveValue(
    "Keep this draft",
  );
  await act(async () => window.history.back());
  await screen.findByRole("dialog", { name: "Save your changes?" });
  fireEvent.click(screen.getByRole("button", { name: "Discard Changes" }));
  await waitFor(() =>
    expect(screen.queryByRole("complementary")).not.toBeInTheDocument(),
  );
  expect(location.search).toBe("");
});
it("keeps view/editor close controls outside the scrolling body and uses the same guarded dismissal", async () => {
  mount();
  fireEvent.click(screen.getByRole("button", { name: `View ${record.title}` }));
  const dialog = await screen.findByRole("complementary", {
    name: record.title,
  });
  const footer = dialog.querySelector("footer")!;
  expect(footer.closest(".working-panel-body")).toBeNull();
  expect(
    within(footer as HTMLElement).getByRole("button", { name: "Close" }),
  ).toBeInTheDocument();
  expect(within(dialog).getByText("ACADEMIC RECORD")).toBeInTheDocument();
  expect(
    within(dialog).queryByRole("link", { name: "Open in Record Library" }),
  ).not.toBeInTheDocument();
  expect(footer.querySelector(".record-footer-actions")).toContainElement(
    within(footer as HTMLElement).getByRole("button", { name: "Close" }),
  );
  expect(footer.querySelector(".muted-text")).toHaveTextContent("Created:");
  expect(footer.querySelector(".muted-text")).toHaveTextContent("Updated:");
  fireEvent.click(within(dialog).getByRole("button", { name: "Edit record" }));
  expect(screen.getByLabelText("Title (required)")).toHaveFocus();
  fireEvent.change(screen.getByLabelText("Title (required)"), {
    target: { value: "Unsaved" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Close working panel" }));
  fireEvent.click(screen.getByRole("button", { name: "Keep Editing" }));
  expect(screen.getByLabelText("Title (required)")).toHaveValue("Unsaved");
});
