// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import "@testing-library/jest-dom/vitest";
import {
  RecordContent,
  LocalTimestamp,
  RecordBadges,
  readableDate,
} from "@/features/library/record-detail";
import { ToastProvider } from "@/components/shared/toast-provider";
import { RecordForm } from "@/features/library/record-form";
import { FileSelection } from "@/features/attachments/file-selection";
import { useState } from "react";
import { uploadEvidence } from "@/features/attachments/upload-files";
import type { AcademicRecord } from "@/schemas/record";
const record = {
  id: "A".repeat(20),
  category: "research",
  status: "active",
  title: "A research record",
  accomplishmentDate: "2026-01-01",
  startDate: "",
  endDate: "",
  description: "First line\nSecond line",
  organization: "University",
  collaborators: ["Ada Lovelace", "Grace Hopper"],
  tags: ["R".repeat(20), "T".repeat(20)],
  resolvedTags: [
    { id: "R".repeat(20), name: "Research", status: "active" },
    { id: "T".repeat(20), name: "Teaching", status: "active" },
  ],
  externalUrl: "",
  createdAt: "2026-01-01T10:00:00Z",
  updatedAt: "2026-01-02T10:00:00Z",
} as AcademicRecord;
const response = (body: unknown, ok = true) => ({ ok, json: async () => body });
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});
it("presents dates without time-zone shifts, accessible status, and individual unchanged contributor/tag pills", () => {
  expect(readableDate("2026-01-01")).toBe("January 1, 2026");
  render(
    <>
      <RecordBadges record={record} />
      <RecordContent record={record} />
    </>,
  );
  expect(screen.getByText("Active")).toHaveClass("record-status-active");
  expect(
    within(screen.getByRole("region", { name: "Contributors" }))
      .getAllByRole("listitem")
      .map((item) => item.textContent),
  ).toEqual(record.collaborators);
  expect(
    within(screen.getByRole("region", { name: "Tags" }))
      .getAllByRole("listitem")
      .map((item) => item.textContent),
  ).toEqual(record.resolvedTags?.map((tag) => tag.name));
  expect(screen.getByText("Details").closest("details")).not.toHaveAttribute(
    "open",
  );
  const timestamp = document.querySelector(
    `time[datetime="${record.createdAt}"]`,
  )!;
  expect(timestamp).not.toBeVisible();
  expect(timestamp.textContent).not.toBe(record.createdAt);
  fireEvent.click(screen.getByText("Details"));
  expect(screen.getByText("January 1, 2026")).toBeVisible();
});
it("lists removable file selections and rejects invalid or oversized files before any network requests", () => {
  function Harness() {
    const [files, setFiles] = useState<File[]>([]);
    return <FileSelection files={files} onChange={setFiles} />;
  }
  render(<Harness />);
  const input = screen.getByLabelText("Choose supporting documents");
  fireEvent.change(input, {
    target: {
      files: [new File(["pdf"], "one.pdf"), new File(["png"], "two.png")],
    },
  });
  expect(
    screen.getByRole("list", { name: "Selected files" }).children,
  ).toHaveLength(2);
  fireEvent.click(screen.getByRole("button", { name: "Remove one.pdf" }));
  expect(
    screen.queryByRole("button", { name: "Remove one.pdf" }),
  ).not.toBeInTheDocument();
  const large = new File(["x"], "large.pdf");
  Object.defineProperty(large, "size", { value: 25 * 1024 * 1024 + 1 });
  for (const file of [
    new File(["exe"], "bad.exe"),
    large,
    new File([], "empty.pdf"),
  ]) {
    fireEvent.change(input, { target: { files: [file] } });
    expect(screen.getByRole("alert")).toHaveTextContent("up to 25 MB");
    expect(
      screen.getByRole("list", { name: "Selected files" }).children,
    ).toHaveLength(1);
  }
});
it("continues a bounded selected batch after a transfer failure, preserving successes without repeating their grants", async () => {
  let reservations = 0;
  const fetcher = vi.fn(async (url: string) => {
    if (url === "/upload/2") return response({}, false);
    if (url.startsWith("/upload/") || url.endsWith("/complete"))
      return response({});
    reservations++;
    return response({
      id: String(reservations).repeat(32),
      upload: { url: `/upload/${reservations}`, fields: {} },
    });
  });
  vi.stubGlobal("fetch", fetcher);
  const files = ["one", "two", "three"].map(
    (name) => new File(["pdf"], `${name}.pdf`),
  );
  const progress = vi.fn();
  const result = await uploadEvidence(record.id, files, progress);
  expect(result.uploaded).toEqual([files[0], files[2]]);
  expect(result.failures[0].message).toContain("incomplete upload is tracked");
  expect(reservations).toBe(3);
  expect(
    fetcher.mock.calls.filter(([url]) => url.endsWith("/complete")),
  ).toHaveLength(2);
  expect(progress).toHaveBeenCalledWith(expect.stringContaining("File 3 of 3"));
});
it("reports verification and unconfirmed-reservation failures without retrying or pretending completion", async () => {
  const fetcher = vi
    .fn()
    .mockResolvedValueOnce(response({ error: "Denied" }, false))
    .mockResolvedValueOnce(
      response({ id: "2".repeat(32), upload: { url: "/upload", fields: {} } }),
    )
    .mockResolvedValueOnce(response({}))
    .mockResolvedValueOnce(response({ error: "Verification failed" }, false));
  vi.stubGlobal("fetch", fetcher);
  const result = await uploadEvidence(
    record.id,
    [new File(["pdf"], "one.pdf"), new File(["pdf"], "two.pdf")],
    vi.fn(),
  );
  expect(result.uploaded).toHaveLength(0);
  expect(result.failures[0].message).toContain("reservation was not confirmed");
  expect(result.failures[1].message).toContain("Verification failed");
  expect(result.failures[1].message).toContain("retry verification or delete");
  expect(fetcher).toHaveBeenCalledTimes(4);
});
it("creates the record before optional evidence and prevents duplicate creation after partial failure", async () => {
  const onSaved = vi.fn().mockResolvedValue(undefined);
  const fetcher = vi.fn(async (url: string, options?: RequestInit) => {
    if (url === "/api/academic-records") return response({ id: record.id });
    if (url === "/upload") return response({}, false);
    if (options?.method === "POST")
      return response({
        id: "a".repeat(32),
        upload: { url: "/upload", fields: {} },
      });
    throw new Error("Unexpected request");
  });
  vi.stubGlobal("fetch", fetcher);
  render(
    <ToastProvider>
      <RecordForm onSaved={onSaved} onCancel={vi.fn()} />
    </ToastProvider>,
  );
  fireEvent.change(screen.getByLabelText("Title (required)"), {
    target: { value: "New research" },
  });
  fireEvent.change(screen.getByLabelText("Accomplishment date (required)"), {
    target: { value: "2026-01-01" },
  });
  fireEvent.change(screen.getByLabelText("Choose supporting documents"), {
    target: { files: [new File(["pdf"], "evidence.pdf")] },
  });
  fireEvent.click(screen.getByRole("button", { name: "Save record" }));
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "Record saved. 0 files uploaded and verified; 1 failed",
  );
  expect(
    screen.queryByRole("region", { name: /notification/ }),
  ).not.toBeInTheDocument();
  expect(onSaved).not.toHaveBeenCalled();
  expect(screen.getByRole("button", { name: "Save record" })).toBeEnabled();
  fireEvent.click(screen.getByRole("button", { name: "Save record" }));
  await waitFor(() =>
    expect(screen.getByRole("button", { name: "Save record" })).toBeEnabled(),
  );
  expect(
    fetcher.mock.calls.filter(([url]) => url === "/api/academic-records"),
  ).toHaveLength(1);
  expect(onSaved).not.toHaveBeenCalled();
  expect(
    screen.getByRole("button", { name: "Remove evidence.pdf" }),
  ).toBeVisible();
});
it("supports creating without evidence and editing without changing stored tags or contributors", async () => {
  const onSaved = vi.fn().mockResolvedValue(undefined);
  const fetcher = vi.fn().mockResolvedValue(response({ id: record.id }));
  vi.stubGlobal("fetch", fetcher);
  render(
    <ToastProvider>
      <RecordForm record={record} onSaved={onSaved} onCancel={vi.fn()} />
    </ToastProvider>,
  );
  expect(
    screen.queryByRole("button", { name: "Browse Files" }),
  ).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Save record" }));
  await waitFor(() => expect(onSaved).toHaveBeenCalled());
  expect(JSON.parse(fetcher.mock.calls[0][1].body)).toMatchObject({
    tags: record.tags,
    collaborators: record.collaborators,
  });
  expect(fetcher.mock.calls[0][1].method).toBe("PUT");
  expect(
    screen.getByRole("region", { name: "success notification" }),
  ).toHaveTextContent("Record saved");
});
it.each([false, true])(
  "creates with optional evidence=%s and opens details only after verification",
  async (withEvidence) => {
    const events: string[] = [];
    const onSaved = vi.fn(async () => {
      events.push("opened");
    });
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        events.push(url);
        if (url === "/api/academic-records") return response({ id: record.id });
        if (url.endsWith("/attachments"))
          return response({
            id: "a".repeat(32),
            upload: { url: "/upload", fields: {} },
          });
        return response({});
      }),
    );
    render(<RecordForm onSaved={onSaved} onCancel={vi.fn()} />);
    fireEvent.change(screen.getByLabelText("Title (required)"), {
      target: { value: "New record" },
    });
    fireEvent.change(screen.getByLabelText("Accomplishment date (required)"), {
      target: { value: "2026-01-01" },
    });
    if (withEvidence)
      fireEvent.change(screen.getByLabelText("Choose supporting documents"), {
        target: { files: [new File(["pdf"], "evidence.pdf")] },
      });
    fireEvent.click(screen.getByRole("button", { name: "Save record" }));
    await waitFor(() => expect(onSaved).toHaveBeenCalledWith(record.id));
    expect(events[0]).toBe("/api/academic-records");
    expect(events).toContain("opened");
    if (withEvidence)
      expect(events.findIndex((url) => url.endsWith("/complete"))).toBeLessThan(
        events.indexOf("opened"),
      );
    else expect(events).toHaveLength(2);
  },
);
it("localizes technical timestamps using browser defaults while preserving UTC attributes and safely handling unavailable values", () => {
  render(
    <>
      <LocalTimestamp value={record.createdAt} />
      <LocalTimestamp value="invalid" />
      <LocalTimestamp />
    </>,
  );
  const expected = new Intl.DateTimeFormat(undefined, {
    year: "numeric",
    month: "long",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZoneName: "short",
  }).format(new Date(record.createdAt));
  expect(screen.getByText(expected)).toHaveAttribute(
    "datetime",
    record.createdAt,
  );
  expect(screen.getAllByText("Not available")).toHaveLength(2);
});
it("accepts dropped files, deduplicates them, gives drag feedback, and blocks drops while disabled", () => {
  const files = [
    new File(["pdf"], "evidence.pdf"),
    new File(["png"], "image.png"),
  ];
  const onChange = vi.fn();
  const view = render(<FileSelection files={[]} onChange={onChange} />);
  const zone = screen.getByRole("group", {
    name: "Supporting document file selection",
  });
  fireEvent.dragEnter(zone, { dataTransfer: { types: ["Files"], files } });
  expect(zone).toHaveClass("is-dragging");
  fireEvent.drop(zone, { dataTransfer: { files: [...files, files[0]] } });
  expect(onChange).toHaveBeenCalledWith(files);
  expect(zone).not.toHaveClass("is-dragging");
  view.rerender(<FileSelection files={[]} onChange={onChange} disabled />);
  fireEvent.drop(zone, { dataTransfer: { files } });
  expect(onChange).toHaveBeenCalledTimes(1);
  view.rerender(<FileSelection files={[]} onChange={onChange} />);
  fireEvent.drop(zone, {
    dataTransfer: { files: [new File(["bad"], "bad.exe")] },
  });
  expect(onChange).toHaveBeenCalledTimes(1);
  expect(screen.getByRole("alert")).toHaveTextContent("25 MB");
});
it("keeps registered, archived and legacy labels distinct in the compact view and leaves Details collapsed", () => {
  render(
    <RecordContent
      record={{
        ...record,
        resolvedTags: [
          { id: record.tags[0], name: "Research", status: "archived" },
          record.resolvedTags![1],
        ],
        legacyTags: ["legacy research"],
      }}
    />,
  );
  expect(
    within(screen.getByRole("region", { name: "Tags" })).getByText(
      "Research (archived)",
    ),
  ).toBeInTheDocument();
  expect(
    within(
      screen.getByRole("region", { name: "Legacy tag labels (not assigned)" }),
    ).getByText("legacy research"),
  ).toBeInTheDocument();
  expect(
    within(screen.getByRole("region", { name: "Tags" })).queryByText(
      "legacy research",
    ),
  ).not.toBeInTheDocument();
  expect(screen.getByText("Details").closest("details")).not.toHaveAttribute(
    "open",
  );
});

it("retains a rejected edit and reports one error per attempt", async () => {
  const onSaved = vi.fn();
  const fetcher = vi
    .fn()
    .mockResolvedValue({
      ...response({ error: "Edit denied" }, false),
      status: 403,
    });
  vi.stubGlobal("fetch", fetcher);
  render(
    <ToastProvider>
      <RecordForm record={record} onSaved={onSaved} onCancel={vi.fn()} />
    </ToastProvider>,
  );
  const title = screen.getByLabelText("Title (required)");
  fireEvent.change(title, { target: { value: "Revised research" } });
  for (const attempt of [1, 2]) {
    fireEvent.click(screen.getByRole("button", { name: "Save record" }));
    expect(await screen.findByText("Edit denied")).toBeVisible();
    expect(
      screen.getByRole("region", { name: "error notification" }),
    ).toHaveTextContent("Unable to save record");
    expect(
      screen.queryByRole("region", { name: "success notification" }),
    ).not.toBeInTheDocument();
    expect(title).toHaveValue("Revised research");
    expect(fetcher).toHaveBeenCalledTimes(attempt);
    expect(fetcher.mock.calls[attempt - 1][1].method).toBe("PUT");
    expect(onSaved).not.toHaveBeenCalled();
  }
});
