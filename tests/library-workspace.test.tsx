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
import { RecordForm } from "@/features/library/record-form";
import { Library } from "@/features/library/library";
import type { AcademicRecord } from "@/schemas/record";
const record: AcademicRecord = {
  id: "A".repeat(20),
  ownerUid: "owner",
  schemaVersion: 1,
  status: "active",
  category: "publication",
  title: "Academic paper",
  accomplishmentDate: "2026-10-01",
  description: "Research description",
  organization: "University",
  startDate: "",
  endDate: "",
  collaborators: [],
  tags: [],
  externalUrl: "",
  createdAt: "2026-10-01T12:00:00Z",
  updatedAt: "2026-10-01T12:00:00Z",
};
const response = (value: unknown, ok = true, status = ok ? 200 : 400) => ({
  ok,
  status,
  json: async () => value,
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  localStorage.clear();
  history.replaceState({}, "", "/library");
});
function fill() {
  fireEvent.change(screen.getByLabelText("Title (required)"), {
    target: { value: "New contribution" },
  });
  fireEvent.change(screen.getByLabelText("Accomplishment date (required)"), {
    target: { value: "2026-10-01" },
  });
}
function select(files: File[]) {
  fireEvent.click(screen.getByRole("tab", { name: "Attachments" }));
  fireEvent.change(screen.getByLabelText("Choose supporting documents"), {
    target: { files },
  });
}
it("switches list/cards without fetching, persists the view and targets Attachments without a fabricated count", async () => {
  const fetcher = vi.fn(async (url: string) =>
    response(
      url.endsWith("attachments")
        ? { attachments: [], nextCursor: null }
        : record,
    ),
  );
  vi.stubGlobal("fetch", fetcher);
  render(
    <Library
      initialPage={{
        records: [record],
        nextCursor: null,
        evidencePresence: { [record.id]: true },
      }}
    />,
  );
  fireEvent.click(screen.getByRole("radio", { name: "Card view" }));
  expect(screen.getByRole("table")).toHaveClass("record-directory-cards");
  expect(localStorage.getItem("dossierhub.library-view")).toBe("cards");
  expect(fetcher).not.toHaveBeenCalled();
  fireEvent.click(
    screen.getByRole("button", {
      name: `Open attachments for ${record.title}`,
    }),
  );
  await screen.findByRole("complementary", { name: record.title });
  expect(screen.getByRole("tab", { name: "Attachments" })).toHaveAttribute(
    "aria-selected",
    "true",
  );
  expect(screen.getByRole("row", { current: true })).toHaveClass("is-selected");
  expect(screen.getByRole("button", { name: "Browse Files" })).toBeVisible();
});
it("preserves fields and selected files across all four sections and guards a files-only exit", async () => {
  const cancel = vi.fn();
  vi.stubGlobal(
    "fetch",
    vi.fn().mockResolvedValue(response({ tags: [], nextCursor: null })),
  );
  render(<RecordForm onSaved={vi.fn()} onCancel={cancel} />);
  fill();
  select([new File(["pdf"], "paper.pdf")]);
  fireEvent.click(screen.getByRole("tab", { name: "Links" }));
  fireEvent.change(screen.getByLabelText("External reference URL"), {
    target: { value: "https://example.edu/paper" },
  });
  fireEvent.click(screen.getByRole("tab", { name: "Details" }));
  expect(screen.getByLabelText("Title (required)")).toHaveValue(
    "New contribution",
  );
  fireEvent.click(screen.getByRole("tab", { name: "Attachments" }));
  expect(
    screen.getByRole("button", { name: "Remove paper.pdf" }),
  ).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
  fireEvent.click(screen.getByRole("button", { name: "Keep Editing" }));
  expect(cancel).not.toHaveBeenCalled();
  expect(
    screen.getByRole("button", { name: "Remove paper.pdf" }),
  ).toBeVisible();
});
it("persists the parent first, retains failed files, and resumes Save & Exit without duplicate parents or successful uploads", async () => {
  const cancel = vi.fn(),
    saved = vi.fn().mockResolvedValue(undefined);
  let reservations = 0,
    failVerification = true;
  const fetcher = vi.fn(async (url: string, options?: RequestInit) => {
    if (url === "/api/academic-records") return response({ id: record.id });
    if (url.endsWith("/attachments") && options?.method === "POST") {
      reservations++;
      return response({
        id: String(reservations).repeat(32),
        upload: { fields: {}, url: `http://local-upload/${reservations}` },
      });
    }
    if (url.startsWith("http://local-upload")) return response({});
    if (url.endsWith("/complete")) {
      if (url.includes("2".repeat(32)) && failVerification) {
        failVerification = false;
        return response(
          { error: "Temporary verification failure" },
          false,
          503,
        );
      }
      return response({ id: "ok" });
    }
    if (url.endsWith("/attachments"))
      return response({ attachments: [], nextCursor: null });
    if (url.includes("2".repeat(32))) return response({ state: "pending" });
    return response(record);
  });
  vi.stubGlobal("fetch", fetcher);
  render(<RecordForm onSaved={saved} onCancel={cancel} panel />);
  fill();
  select([new File(["one"], "one.pdf"), new File(["two"], "two.pdf")]);
  fireEvent.click(screen.getByRole("button", { name: "Save & Exit" }));
  const confirmation = await screen.findByRole("dialog", {
    name: "Save your changes?",
  });
  await waitFor(() =>
    expect(within(confirmation).getByRole("alert")).toHaveTextContent(
      "Record saved",
    ),
  );
  expect(cancel).not.toHaveBeenCalled();
  expect(saved).not.toHaveBeenCalled();
  expect(reservations).toBe(2);
  fireEvent.click(
    within(confirmation).getByRole("button", { name: "Save & Exit" }),
  );
  await waitFor(() => expect(cancel).toHaveBeenCalledTimes(1));
  expect(saved).toHaveBeenCalledWith(record.id);
  expect(
    fetcher.mock.calls.filter(([url]) => url === "/api/academic-records"),
  ).toHaveLength(1);
  expect(
    fetcher.mock.calls.filter(([url]) => url.startsWith("http://local-upload")),
  ).toHaveLength(2);
  expect(reservations).toBe(2);
  expect(fetcher.mock.calls[0][0]).toBe("/api/academic-records");
});
it("preserves a pending record selection after Save & Exit and blocks duplicate saves", async () => {
  const other = { ...record, id: "B".repeat(20), title: "Other record" };
  let release!: () => void;
  const fetcher = vi.fn(async (url: string, options?: RequestInit) => {
    if (url === "/api/academic-records" && options?.method === "POST") {
      await new Promise<void>((resolve) => {
        release = resolve;
      });
      return response({ id: record.id });
    }
    if (url.includes("?"))
      return response({ records: [record, other], nextCursor: null });
    return response(url.endsWith(other.id) ? other : record);
  });
  vi.stubGlobal("fetch", fetcher);
  render(
    <Library initialPage={{ records: [record, other], nextCursor: null }} />,
  );
  fireEvent.click(screen.getByRole("button", { name: "Add Record" }));
  fill();
  fireEvent.click(screen.getByRole("button", { name: other.title }));
  const dialog = screen.getByRole("dialog", { name: "Save your changes?" });
  fireEvent.click(within(dialog).getByRole("button", { name: "Save & Exit" }));
  expect(
    within(dialog).getByRole("button", { name: "Saving…" }),
  ).toBeDisabled();
  await act(async () => release());
  await screen.findByRole("complementary", { name: other.title });
  expect(
    fetcher.mock.calls.filter(([url]) => url === "/api/academic-records"),
  ).toHaveLength(1);
});
it("blocks blind recreation after a lost parent response and retains the draft", async () => {
  const fetcher = vi.fn().mockRejectedValue(Error("offline"));
  vi.stubGlobal("fetch", fetcher);
  render(<RecordForm onSaved={vi.fn()} onCancel={vi.fn()} />);
  fill();
  fireEvent.click(screen.getByRole("button", { name: "Save record" }));
  await screen.findByText(/Check your connection/);
  fireEvent.click(screen.getByRole("button", { name: "Save record" }));
  await screen.findByText(/automatic retry is blocked/);
  expect(fetcher).toHaveBeenCalledTimes(1);
  expect(screen.getByLabelText("Title (required)")).toHaveValue(
    "New contribution",
  );
});
it("retains files on validation failure and reveals the invalid field's section", async () => {
  render(<RecordForm onSaved={vi.fn()} onCancel={vi.fn()} />);
  select([new File(["pdf"], "paper.pdf")]);
  fireEvent.click(screen.getByRole("button", { name: "Save record" }));
  await screen.findByRole("alert");
  expect(screen.getByRole("tab", { name: "Details" })).toHaveAttribute(
    "aria-selected",
    "true",
  );
  fireEvent.click(screen.getByRole("tab", { name: "Attachments" }));
  expect(
    screen.getByRole("button", { name: "Remove paper.pdf" }),
  ).toBeVisible();
});
it("guards a files-only draft on an existing record without treating File objects as JSON fields", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn().mockResolvedValue(response({ attachments: [], nextCursor: null })),
  );
  const cancel = vi.fn();
  render(
    <RecordForm
      record={record}
      readOnly
      panel
      onSaved={vi.fn()}
      onCancel={cancel}
    />,
  );
  select([new File(["pdf"], "paper.pdf")]);
  fireEvent.keyDown(screen.getByRole("complementary"), { key: "Escape" });
  expect(
    screen.getByRole("dialog", { name: "Save your changes?" }),
  ).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Keep Editing" }));
  expect(cancel).not.toHaveBeenCalled();
  expect(
    screen.getByRole("button", { name: "Remove paper.pdf" }),
  ).toBeVisible();
});
it("uses the existing modal host for contextual edits and only one focus trap for unsaved decisions", async () => {
  vi.stubGlobal("scrollTo", vi.fn());
  vi.stubGlobal(
    "fetch",
    vi.fn().mockResolvedValue(response({ attachments: [], nextCursor: null })),
  );
  render(
    <Library
      previewOnly
      initialPage={{ records: [], nextCursor: null }}
      initialTarget={{
        record,
        attachment: null,
        resolution: {
          availability: "available",
          ref: { type: "academicRecord", id: record.id },
          type: "academicRecord",
          title: record.title,
          status: "active",
          href: `/library?record=${record.id}`,
        },
      }}
    />,
  );
  expect(screen.getAllByRole("dialog")).toHaveLength(1);
  fireEvent.click(screen.getByRole("button", { name: "Edit record" }));
  fireEvent.change(screen.getByLabelText("Title (required)"), {
    target: { value: "Unsaved contextual edit" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Close record dialog" }));
  expect(screen.getAllByRole("dialog")).toHaveLength(1);
  expect(
    screen.getByRole("dialog", { name: "Save your changes?" }),
  ).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Keep Editing" }));
  expect(screen.getByLabelText("Title (required)")).toHaveValue(
    "Unsaved contextual edit",
  );
});
it("does not offer parent Save & Exit as a way to finish an independent pending document rename", async () => {
  const id = "a".repeat(32);
  vi.stubGlobal(
    "fetch",
    vi.fn().mockResolvedValue(
      response({
        attachments: [
          {
            id,
            recordId: record.id,
            displayName: "Evidence",
            filename: "evidence.pdf",
            size: 3,
            mime: "application/pdf",
            state: "ready",
            createdAt: record.createdAt,
            error: null,
          },
        ],
        nextCursor: null,
      }),
    ),
  );
  render(
    <RecordForm
      record={record}
      readOnly
      panel
      initialSection="attachments"
      onSaved={vi.fn()}
      onCancel={vi.fn()}
    />,
  );
  const rename = await screen.findByRole("button", { name: "Rename Evidence" });
  fireEvent.click(rename);
  fireEvent.click(screen.getByRole("button", { name: "Close working panel" }));
  const dialog = screen.getByRole("dialog", { name: "Save your changes?" });
  expect(
    within(dialog).queryByRole("button", { name: "Save & Exit" }),
  ).not.toBeInTheDocument();
  expect(
    within(dialog).getByRole("button", { name: "Keep Editing" }),
  ).toBeEnabled();
});
it("allows an explicit rejected creation to retry without losing fields", async () => {
  const saved = vi.fn().mockResolvedValue(undefined);
  const fetcher = vi
    .fn()
    .mockResolvedValueOnce(
      response(
        { error: "Check record", fields: { title: ["Rejected title"] } },
        false,
        400,
      ),
    )
    .mockResolvedValue(response({ id: record.id }));
  vi.stubGlobal("fetch", fetcher);
  render(<RecordForm onSaved={saved} onCancel={vi.fn()} />);
  fill();
  fireEvent.click(screen.getByRole("button", { name: "Save record" }));
  await screen.findByText("Check record");
  expect(screen.getByLabelText("Title (required)")).toHaveValue(
    "New contribution",
  );
  fireEvent.click(screen.getByRole("button", { name: "Save record" }));
  await waitFor(() => expect(saved).toHaveBeenCalledWith(record.id));
  expect(fetcher).toHaveBeenCalledTimes(2);
});
it("fails closed when a successful create response omits its durable ID", async () => {
  const fetcher = vi.fn().mockResolvedValue(response({}));
  vi.stubGlobal("fetch", fetcher);
  render(<RecordForm onSaved={vi.fn()} onCancel={vi.fn()} />);
  fill();
  fireEvent.click(screen.getByRole("button", { name: "Save record" }));
  await screen.findByText(/save response could not identify/);
  fireEvent.click(screen.getByRole("button", { name: "Save record" }));
  await screen.findByText(/automatic retry is blocked/);
  expect(fetcher).toHaveBeenCalledTimes(1);
});
it("clears editor operation guards after saving a contextual preview so the detail can close", async () => {
  vi.stubGlobal("scrollTo", vi.fn());
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, options?: RequestInit) =>
      response(
        options?.method === "PUT"
          ? { id: record.id }
          : url.endsWith("attachments")
            ? { attachments: [], nextCursor: null }
            : record,
      ),
    ),
  );
  render(
    <Library
      previewOnly
      initialPage={{ records: [], nextCursor: null }}
      initialTarget={{
        record,
        attachment: null,
        resolution: {
          availability: "available",
          ref: { type: "academicRecord", id: record.id },
          type: "academicRecord",
          title: record.title,
          status: "active",
          href: `/library?record=${record.id}`,
        },
      }}
    />,
  );
  fireEvent.click(screen.getByRole("button", { name: "Edit record" }));
  fireEvent.change(screen.getByLabelText("Title (required)"), {
    target: { value: "Updated paper" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Save record" }));
  await screen.findByRole("dialog", { name: record.title });
  fireEvent.click(screen.getByRole("button", { name: "Close record dialog" }));
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
});
it("opens another section of the selected record without discarding its existing draft or refetching", async () => {
  const fetcher = vi.fn(async (url: string) =>
    response(
      url.endsWith("attachments")
        ? { attachments: [], nextCursor: null }
        : record,
    ),
  );
  vi.stubGlobal("fetch", fetcher);
  render(
    <Library
      initialPage={{
        records: [record],
        nextCursor: null,
        evidencePresence: { [record.id]: true },
      }}
    />,
  );
  fireEvent.click(screen.getByRole("button", { name: record.title }));
  await screen.findByRole("complementary", { name: record.title });
  fireEvent.click(screen.getByRole("button", { name: "Edit record" }));
  fireEvent.change(screen.getByLabelText("Title (required)"), {
    target: { value: "Retain this draft" },
  });
  fireEvent.click(
    screen.getByRole("button", {
      name: `Open attachments for ${record.title}`,
    }),
  );
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  expect(screen.getByRole("tab", { name: "Attachments" })).toHaveAttribute(
    "aria-selected",
    "true",
  );
  fireEvent.click(screen.getByRole("tab", { name: "Details" }));
  expect(screen.getByLabelText("Title (required)")).toHaveValue(
    "Retain this draft",
  );
  expect(
    fetcher.mock.calls.filter(
      ([url]) => url === `/api/academic-records/${record.id}`,
    ),
  ).toHaveLength(1);
});
it("uses one attachment heading and one file-type guidance block in the coordinated panel", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn().mockResolvedValue(response({ attachments: [], nextCursor: null })),
  );
  render(
    <RecordForm
      record={record}
      readOnly
      panel
      initialSection="attachments"
      onSaved={vi.fn()}
      onCancel={vi.fn()}
    />,
  );
  await screen.findByText(/No attachments in this loaded set/);
  expect(
    screen.getAllByRole("heading", {
      name: "Supporting documents",
    }),
  ).toHaveLength(1);
  expect(
    screen.queryByRole("heading", {
      name: "Supporting documents and evidence",
    }),
  ).not.toBeInTheDocument();
  expect(screen.getAllByText(/PDF, DOCX, PPTX, PNG or JPEG/)).toHaveLength(1);
});
it("presents real internal and external references without creating relationships", async () => {
  const writeText = vi.fn().mockResolvedValue(undefined);
  vi.stubGlobal("navigator", { ...navigator, clipboard: { writeText } });
  const value = { ...record, externalUrl: "https://example.edu/reference" };
  render(
    <RecordForm
      record={value}
      readOnly
      panel
      initialSection="links"
      onSaved={vi.fn()}
      onCancel={vi.fn()}
    />,
  );
  expect(
    screen.getByRole("heading", { name: "Internal record reference" }),
  ).toBeInTheDocument();
  expect(screen.getByRole("link", { name: value.externalUrl })).toHaveAttribute(
    "href",
    value.externalUrl,
  );
  fireEvent.click(
    screen.getByRole("button", { name: `Copy link to ${record.title}` }),
  );
  await waitFor(() =>
    expect(writeText).toHaveBeenCalledWith(
      `${location.origin}/library?record=${record.id}`,
    ),
  );
  expect(
    screen.queryByText(/Other modules reference this canonical record/),
  ).not.toBeInTheDocument();
});
it("shows honest Links and Tags empty states and retains tag-edit drafts across sections", async () => {
  render(
    <RecordForm
      record={record}
      readOnly
      panel
      initialSection="links"
      onSaved={vi.fn()}
      onCancel={vi.fn()}
    />,
  );
  expect(screen.getByText("No external reference")).toBeVisible();
  fireEvent.click(screen.getByRole("tab", { name: "Tags" }));
  expect(screen.getByText("0 assigned")).toBeVisible();
  expect(screen.getByText("No tags assigned")).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "Edit tags" }));
  expect(screen.getByRole("combobox", { name: "Tags" })).toBeVisible();
  expect(screen.getByRole("link", { name: "Manage tags" })).toHaveAttribute(
    "href",
    "/library/tags",
  );
  fireEvent.click(screen.getByRole("tab", { name: "Details" }));
  fireEvent.change(screen.getByLabelText("Title (required)"), {
    target: { value: "Retained tag editing draft" },
  });
  fireEvent.click(screen.getByRole("tab", { name: "Tags" }));
  expect(screen.getByText("0 selected")).toBeVisible();
  fireEvent.click(screen.getByRole("link", { name: "Manage tags" }));
  fireEvent.click(screen.getByRole("button", { name: "Keep Editing" }));
  fireEvent.click(screen.getByRole("button", { name: "Close working panel" }));
  fireEvent.click(screen.getByRole("button", { name: "Keep Editing" }));
  fireEvent.click(screen.getByRole("tab", { name: "Details" }));
  expect(screen.getByLabelText("Title (required)")).toHaveValue(
    "Retained tag editing draft",
  );
});
it("counts actual assigned tag IDs including archived tags, separately from legacy labels", () => {
  const tag = {
    id: "T".repeat(20),
    name: "Research",
    status: "archived" as const,
  };
  render(
    <RecordForm
      record={{
        ...record,
        tags: [tag.id],
        resolvedTags: [tag],
        legacyTags: ["Old label"],
      }}
      readOnly
      panel
      initialSection="tags"
      onSaved={vi.fn()}
      onCancel={vi.fn()}
    />,
  );
  expect(screen.getByText("1 assigned")).toBeVisible();
  expect(
    within(screen.getByRole("region", { name: "Global Tags" })).getByText(
      "Research (archived)",
    ),
  ).toBeVisible();
  expect(screen.getByText(/Legacy labels \(not assigned\)/)).toHaveTextContent(
    "Old label",
  );
  fireEvent.click(screen.getByRole("button", { name: "Edit tags" }));
  expect(screen.getByRole("combobox", { name: "Tags" })).toHaveFocus();
  fireEvent.click(screen.getByRole("button", { name: "Remove tag Research" }));
  expect(screen.getByText("0 selected")).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "Close working panel" }));
  expect(
    screen.getByRole("dialog", { name: "Save your changes?" }),
  ).toBeInTheDocument();
});
