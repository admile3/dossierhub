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
import { RecordDirectory } from "@/features/library/record-directory";
import type { AcademicRecord } from "@/schemas/record";
const record = {
  id: "A".repeat(20),
  title: "Research paper",
  category: "research",
  status: "active",
  accomplishmentDate: "2026-10-20",
} as AcademicRecord;
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});
it("has labeled columns, a verified evidence indicator, and independent accessible record actions", () => {
  const onView = vi.fn(),
    onEdit = vi.fn(),
    onStatus = vi.fn();
  render(
    <RecordDirectory
      page={{
        records: [record],
        nextCursor: null,
        evidencePresence: { [record.id]: true },
      }}
      disabled={false}
      onView={onView}
      onEdit={onEdit}
      onStatus={onStatus}
    />,
  );
  expect(
    screen.getAllByRole("columnheader").map((th) => th.textContent),
  ).toEqual(["Record", "Category", "Date", "Status", "Actions"]);
  expect(
    screen.getByRole("button", { name: "Open attachments for Research paper" }),
  ).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Research paper" }));
  fireEvent.click(screen.getByRole("button", { name: "View Research paper" }));
  fireEvent.click(screen.getByRole("button", { name: "Edit Research paper" }));
  expect(onView).toHaveBeenCalledTimes(2);
  expect(onEdit).toHaveBeenCalledWith(record);
  fireEvent.click(screen.getByLabelText("More actions for Research paper"));
  fireEvent.click(
    screen.getByRole("button", { name: "Archive Research paper" }),
  );
  expect(onStatus).toHaveBeenCalledWith(record);
  expect(onView).toHaveBeenCalledTimes(2);
  expect(
    screen.getByRole("button", { name: "Copy link to Research paper" }),
  ).toHaveAttribute("title", "Copy link to Research paper");
  expect(
    screen.queryByRole("button", { name: /Download/ }),
  ).not.toBeInTheDocument();
});
it("keeps unknown presence honest and restores archived records through the same disclosure", () => {
  const onStatus = vi.fn();
  render(
    <RecordDirectory
      page={{
        records: [{ ...record, status: "archived" }],
        nextCursor: null,
        evidencePresence: { [record.id]: null },
      }}
      disabled={false}
      onView={vi.fn()}
      onEdit={vi.fn()}
      onStatus={onStatus}
    />,
  );
  expect(
    screen.queryByRole("img", { name: "Available supporting documents" }),
  ).not.toBeInTheDocument();
  expect(
    screen.getByRole("img", {
      name: /availability not checked or unavailable/,
    }),
  ).toHaveAttribute("title", expect.stringContaining("Open the record"));
  fireEvent.click(screen.getByLabelText("More actions for Research paper"));
  fireEvent.click(
    screen.getByRole("button", { name: "Restore Research paper" }),
  );
  expect(onStatus).toHaveBeenCalled();
});
it("copies the stable record URL without opening the record", async () => {
  const writeText = vi.fn().mockResolvedValue(undefined);
  const descriptor = Object.getOwnPropertyDescriptor(navigator, "clipboard");
  Object.defineProperty(navigator, "clipboard", {
    configurable: true,
    value: { writeText },
  });
  try {
    const onView = vi.fn();
    render(
      <RecordDirectory
        page={{ records: [record], nextCursor: null }}
        disabled={false}
        onView={onView}
        onEdit={vi.fn()}
        onStatus={vi.fn()}
      />,
    );
    fireEvent.click(
      screen.getByRole("button", { name: "Copy link to Research paper" }),
    );
    expect(writeText).toHaveBeenCalledWith(
      new URL(`/library?record=${record.id}`, location.origin).href,
    );
    expect(onView).not.toHaveBeenCalled();
    expect(within(screen.getByRole("table")).getByRole("status")).toHaveClass(
      "sr-only",
    );
  } finally {
    if (descriptor) Object.defineProperty(navigator, "clipboard", descriptor);
    else Reflect.deleteProperty(navigator, "clipboard");
  }
});
it.each(["list", "cards"] as const)(
  "keeps the inline evidence control independent of the title in %s view",
  (view) => {
    const onAttachments = vi.fn(),
      onView = vi.fn();
    const item = {
      ...record,
      organization: "University",
      resolvedTags: [
        { id: "T".repeat(20), name: "Research tag", status: "active" as const },
      ],
    };
    render(
      <RecordDirectory
        page={{
          records: [item],
          nextCursor: null,
          evidencePresence: { [item.id]: true },
        }}
        view={view}
        disabled={false}
        onView={onView}
        onEdit={vi.fn()}
        onStatus={vi.fn()}
        onAttachments={onAttachments}
      />,
    );
    const indicator = screen.getByRole("button", {
      name: `Open attachments for ${item.title}`,
    });
    expect(indicator).toHaveClass("directory-evidence-button");
    expect(indicator).not.toHaveClass("workspace-icon-button");
    expect(indicator).toHaveAttribute("type", "button");
    indicator.focus();
    expect(indicator).toHaveFocus();
    fireEvent.click(indicator);
    expect(onAttachments).toHaveBeenCalledWith(item);
    expect(onView).not.toHaveBeenCalled();
    const title = screen.getByRole("button", { name: item.title });
    const organization = screen.getByText("University");
    const tags = screen.queryByText("Research tag");
    expect(
      title.compareDocumentPosition(organization) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    if (view === "cards") {
      expect(tags).toBeInTheDocument();
      expect(
        organization.compareDocumentPosition(tags!) &
          Node.DOCUMENT_POSITION_FOLLOWING,
      ).toBeTruthy();
    } else expect(tags).not.toBeInTheDocument();
  },
);
it("reserves an empty organization line in List view without inventing metadata, while Card view keeps tags", () => {
  const item = {
    ...record,
    organization: "",
    resolvedTags: [
      { id: "T".repeat(20), name: "Teaching", status: "active" as const },
    ],
  };
  const props = {
    page: { records: [item], nextCursor: null },
    disabled: false,
    onView: vi.fn(),
    onEdit: vi.fn(),
    onStatus: vi.fn(),
  };
  const view = render(<RecordDirectory {...props} view="list" />);
  const line = view.container.querySelector(".directory-record-organization");
  expect(line).toHaveAttribute("aria-hidden", "true");
  expect(line?.textContent?.trim()).toBe("");
  expect(screen.queryByText("Teaching")).not.toBeInTheDocument();
  expect(screen.getByRole("button", { name: item.title })).toHaveAttribute(
    "title",
    item.title,
  );
  view.rerender(<RecordDirectory {...props} view="cards" />);
  expect(screen.getByText("Teaching")).toBeInTheDocument();
  expect(
    view.container.querySelector(".directory-record-organization"),
  ).toBeNull();
});
