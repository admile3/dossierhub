// @vitest-environment jsdom
import "./helpers/native-dialog";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import "@testing-library/jest-dom/vitest";
import { ToastProvider } from "@/components/shared/toast-provider";
import { ReferenceLink } from "@/features/references/reference-link";
import { ReferencePicker } from "@/features/references/reference-picker";
import { CopyReferenceLink } from "@/features/references/copy-reference-link";
import { OpenReference } from "@/features/references/open-reference";
import { Attachments } from "@/features/attachments/attachments";
import { Library } from "@/features/library/library";
import {
  referenceHref,
  type ItemReference,
  type AvailableReference,
  type LibraryReferenceTarget,
} from "@/schemas/reference";
import type { AcademicRecord } from "@/schemas/record";
import type { Attachment } from "@/schemas/attachment";
const recordId = "A".repeat(20),
  attachmentId = "b".repeat(32);
const record: AcademicRecord = {
  id: recordId,
  ownerUid: "owner",
  schemaVersion: 1,
  status: "active",
  title: "Research paper",
  category: "research",
  description: "Study",
  accomplishmentDate: "2026-10-20",
  startDate: "",
  endDate: "",
  organization: "University",
  collaborators: [],
  tags: [],
  externalUrl: "",
  createdAt: "2026-10-20T12:00:00Z",
  updatedAt: "2026-10-20T12:00:00Z",
};
const attachment: Attachment = {
  id: attachmentId,
  recordId,
  displayName: "Evidence",
  filename: "evidence.pdf",
  size: 100,
  mime: "application/pdf",
  state: "ready",
  createdAt: "2026-10-20T12:00:00Z",
  error: null,
};
const ref: ItemReference = {
  type: "supportingDocument",
  recordId,
  id: attachmentId,
};
const available = (
  ref: ItemReference,
  title: string,
  status: "active" | "archived" = "active",
): AvailableReference => ({
  availability: "available",
  ref,
  type: ref.type,
  title,
  status,
  href: referenceHref(ref),
});
const response = (body: unknown, status = 200) => ({
  ok: status < 400,
  status,
  json: async () => body,
});
const clipboard = Object.getOwnPropertyDescriptor(navigator, "clipboard");
const originalScroll = Object.getOwnPropertyDescriptor(
  HTMLElement.prototype,
  "scrollIntoView",
);
beforeEach(() => {
  Object.defineProperty(HTMLElement.prototype, "scrollIntoView", {
    configurable: true,
    value: vi.fn(),
  });
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  if (clipboard) Object.defineProperty(navigator, "clipboard", clipboard);
  else Reflect.deleteProperty(navigator, "clipboard");
  if (originalScroll)
    Object.defineProperty(
      HTMLElement.prototype,
      "scrollIntoView",
      originalScroll,
    );
  else Reflect.deleteProperty(HTMLElement.prototype, "scrollIntoView");
});
describe("reference link and copy controls", () => {
  it("renders current labels, typed icons and archived context without linking unavailable items", () => {
    const view = render(
      <ReferenceLink resolution={available(ref, "Evidence", "archived")} />,
    );
    expect(
      screen.getByRole("link", {
        name: /Evidence.*Supporting document.*archived record/,
      }),
    ).toHaveAttribute("href", referenceHref(ref));
    view.rerender(
      <ReferenceLink
        resolution={{
          availability: "unavailable",
          ref,
          type: ref.type,
          title: "Unavailable supporting document",
          status: "unavailable",
          href: null,
        }}
      />,
    );
    expect(screen.queryByRole("link")).not.toBeInTheDocument();
    expect(
      screen.getByText("Unavailable supporting document"),
    ).toBeInTheDocument();
  });
  it("copies a stable same-origin item link without fetching content", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText },
    });
    const fetcher = vi.fn();
    vi.stubGlobal("fetch", fetcher);
    render(
      <ToastProvider>
        <CopyReferenceLink reference={ref} title="Evidence" />
      </ToastProvider>,
    );
    fireEvent.click(
      screen.getByRole("button", { name: "Copy link to Evidence" }),
    );
    await screen.findByRole("region", { name: "success notification" });
    expect(writeText).toHaveBeenCalledWith(
      new URL(referenceHref(ref), window.location.origin).href,
    );
    expect(fetcher).not.toHaveBeenCalled();
  });
  it("offers a manual copy field when clipboard permission is unavailable", async () => {
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText: vi.fn().mockRejectedValue(Error("blocked")) },
    });
    render(
      <ToastProvider>
        <CopyReferenceLink reference={ref} title="Evidence" />
      </ToastProvider>,
    );
    fireEvent.click(
      screen.getByRole("button", { name: "Copy link to Evidence" }),
    );
    expect(await screen.findByLabelText("Item link")).toHaveValue(
      new URL(referenceHref(ref), window.location.origin).href,
    );
  });
});
describe("reference picker", () => {
  it("does not read on keystrokes, explains sparse search continuations, and returns a typed record reference", async () => {
    const selected = vi.fn();
    const nextRecord = { ...record, id: "B".repeat(20), title: "Later match" };
    const fetcher = vi.fn(async (url: string, options?: RequestInit) => {
      if (options?.method === "POST")
        return response(
          available(JSON.parse(options.body as string), "Latest label"),
        );
      if (url.includes("cursor="))
        return response({
          records: [nextRecord],
          nextCursor: null,
          scanned: 1,
        });
      if (url.includes("keyword="))
        return response({
          records: [],
          nextCursor: "next-segment",
          scanned: 200,
        });
      return response({ records: [record], nextCursor: null });
    });
    vi.stubGlobal("fetch", fetcher);
    render(<ReferencePicker onSelect={selected} />);
    await screen.findByRole("button", { name: "Select record Research paper" });
    const initial = fetcher.mock.calls.length;
    fireEvent.change(screen.getByLabelText("Search records for a reference"), {
      target: { value: "later" },
    });
    expect(fetcher).toHaveBeenCalledTimes(initial);
    fireEvent.click(
      screen.getByRole("button", { name: "Search / Browse records" }),
    );
    await screen.findByText(/No matches in this segment/);
    expect(screen.getByText(/More records remain/)).toBeInTheDocument();
    fireEvent.click(
      screen.getByRole("button", { name: "Continue reference search" }),
    );
    fireEvent.click(
      await screen.findByRole("button", { name: "Select record Later match" }),
    );
    await waitFor(() => expect(selected).toHaveBeenCalled());
    expect(selected.mock.calls[0][0]).toEqual({
      type: "academicRecord",
      id: nextRecord.id,
    });
    expect(
      fetcher.mock.calls.some(([url]) => url.includes("cursor=next-segment")),
    ).toBe(true);
  });
  it("browses individual ready documents in bounded pages and does not allow pending selections", async () => {
    const selected = vi.fn();
    const later = {
      ...attachment,
      id: "c".repeat(32),
      displayName: "Later evidence",
    };
    const fetcher = vi.fn(async (url: string, options?: RequestInit) => {
      if (options?.method === "POST")
        return response(
          available(JSON.parse(options.body as string), later.displayName),
        );
      if (url.includes("attachments?cursor="))
        return response({ attachments: [later], nextCursor: null });
      if (url.endsWith("/attachments"))
        return response({
          attachments: [
            attachment,
            {
              ...attachment,
              id: "d".repeat(32),
              displayName: "Pending upload",
              state: "pending",
            },
          ],
          nextCursor: attachmentId,
        });
      return response({
        records: [{ ...record, status: "archived" }],
        nextCursor: null,
      });
    });
    vi.stubGlobal("fetch", fetcher);
    render(<ReferencePicker onSelect={selected} />);
    fireEvent.click(
      await screen.findByRole("button", {
        name: "Supporting documents for Research paper",
      }),
    );
    expect(
      await screen.findByRole("button", { name: "Unavailable Pending upload" }),
    ).toBeDisabled();
    fireEvent.click(
      screen.getByRole("button", { name: "More document choices" }),
    );
    fireEvent.click(
      await screen.findByRole("button", {
        name: "Select document Later evidence",
      }),
    );
    await waitFor(() => expect(selected).toHaveBeenCalled());
    expect(selected.mock.calls[0][0]).toEqual({
      type: "supportingDocument",
      recordId,
      id: later.id,
    });
    expect(fetcher.mock.calls.some(([url]) => url.includes("/content"))).toBe(
      false,
    );
  });
  it("rechecks availability before returning a selection", async () => {
    const selected = vi.fn();
    vi.stubGlobal(
      "fetch",
      vi.fn(async (_url: string, options?: RequestInit) =>
        response(
          options?.method === "POST"
            ? {
                availability: "unavailable",
                ref,
                type: ref.type,
                title: "Unavailable supporting document",
                status: "unavailable",
                href: null,
              }
            : { records: [record], nextCursor: null },
        ),
      ),
    );
    render(<ReferencePicker onSelect={selected} />);
    fireEvent.click(
      await screen.findByRole("button", {
        name: "Select record Research paper",
      }),
    );
    await screen.findByText(/That item is no longer available/);
    expect(selected).not.toHaveBeenCalled();
  });
  it("offers loading/error retry and cancellation without creating a relationship", async () => {
    const cancel = vi.fn();
    const fetcher = vi
      .fn()
      .mockResolvedValueOnce(response({ error: "Service unavailable" }, 503))
      .mockResolvedValue(response({ records: [], nextCursor: null }));
    vi.stubGlobal("fetch", fetcher);
    render(<ReferencePicker onSelect={vi.fn()} onCancel={cancel} />);
    expect(screen.getByRole("status")).toHaveTextContent(/Loading reference/);
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Service unavailable",
    );
    fireEvent.click(
      screen.getByRole("button", { name: "Retry reference choices" }),
    );
    await screen.findByText(/No records in this result set/);
    fireEvent.click(screen.getByRole("button", { name: "Cancel picker" }));
    expect(cancel).toHaveBeenCalledOnce();
    expect(
      fetcher.mock.calls.every(([, options]) => options?.method !== "POST"),
    ).toBe(true);
  });
  it("integrates as a collapsed Library control and presents a resolved link after selection", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (_url: string, options?: RequestInit) =>
        response(
          options?.method === "POST"
            ? available({ type: "academicRecord", id: recordId }, record.title)
            : { records: [record], nextCursor: null },
        ),
      ),
    );
    render(<OpenReference />);
    expect(
      screen.queryByLabelText("Search records for a reference"),
    ).not.toBeInTheDocument();
    fireEvent.click(
      screen.getByRole("button", { name: "Find a Record or Document" }),
    );
    fireEvent.click(
      await screen.findByRole("button", {
        name: "Select record Research paper",
      }),
    );
    expect(
      await screen.findByRole("link", {
        name: /Research paper.*Academic record/,
      }),
    ).toHaveAttribute(
      "href",
      referenceHref({ type: "academicRecord", id: recordId }),
    );
    expect(
      screen.queryByLabelText("Search records for a reference"),
    ).not.toBeInTheDocument();
  });
});
describe("deep-linked Library targets", () => {
  it("initializes an archived detail independently of list pagination and renders it again on a fresh mount", async () => {
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockResolvedValue(response({ attachments: [], nextCursor: null })),
    );
    const archived = { ...record, status: "archived" as const };
    const target: LibraryReferenceTarget = {
      record: archived,
      attachment: null,
      resolution: available(
        { type: "academicRecord", id: recordId },
        record.title,
        "archived",
      ),
    };
    for (let refresh = 0; refresh < 2; refresh++) {
      const view = render(
        <Library
          initialPage={{ records: [], nextCursor: null }}
          initialTarget={target}
        />,
      );
      expect(
        screen.getByRole("heading", { name: record.title, level: 2 }),
      ).toBeInTheDocument();
      expect(screen.getByLabelText("View")).toHaveValue("archived");
      expect(screen.getByText(/This record is archived/)).toBeInTheDocument();
      fireEvent.click(screen.getByRole("tab", { name: "Attachments" }));
      await screen.findByText(/No attachments in this loaded set/);
      view.unmount();
    }
  });
  it("shows invalid/unavailable references without opening an unrelated record", () => {
    render(
      <Library
        initialPage={{ records: [record], nextCursor: null }}
        invalidTarget
      />,
    );
    expect(screen.getByText(/This item link is invalid/)).toBeInTheDocument();
    expect(
      screen.queryByRole("heading", { name: record.title, level: 2 }),
    ).not.toBeInTheDocument();
  });
  it("pins the exact document beyond the first 25 items, focuses it, and never opens its content", async () => {
    const firstBatch = Array.from({ length: 25 }, (_, index) => ({
      ...attachment,
      id: index.toString(16).padStart(32, "0"),
      displayName: `Other ${index}`,
    }));
    const fetcher = vi.fn(async (url: string) =>
      response(
        url.endsWith(`/${attachmentId}`)
          ? attachment
          : { attachments: firstBatch, nextCursor: firstBatch[24].id },
      ),
    );
    vi.stubGlobal("fetch", fetcher);
    render(<Attachments recordId={recordId} targetId={attachmentId} />);
    const title = await screen.findByRole("heading", { name: "Evidence" });
    await waitFor(() => expect(title).toHaveFocus());
    expect(title.closest("li")).toHaveClass("reference-target");
    expect(screen.getAllByRole("heading", { name: "Evidence" })).toHaveLength(
      1,
    );
    expect(fetcher).toHaveBeenCalledTimes(2);
    expect(fetcher.mock.calls.every(([url]) => !url.includes("content"))).toBe(
      true,
    );
  });
  it("does not resurrect a deleted target from a stale list row after deletion", async () => {
    let deleted = false;
    vi.spyOn(window, "confirm").mockReturnValue(true);
    const fetcher = vi.fn(async (url: string, options?: RequestInit) => {
      if (options?.method === "DELETE") {
        deleted = true;
        return response({ ok: true });
      }
      if (url.endsWith(`/${attachmentId}`))
        return deleted
          ? response({ error: "Attachment unavailable" }, 404)
          : response(attachment);
      return response({ attachments: [attachment], nextCursor: null });
    });
    vi.stubGlobal("fetch", fetcher);
    render(<Attachments recordId={recordId} targetId={attachmentId} />);
    fireEvent.click(await screen.findByLabelText("More actions for Evidence"));
    fireEvent.click(
      await screen.findByRole("button", { name: "Delete Evidence" }),
    );
    await screen.findByText(/linked supporting document is unavailable/);
    expect(
      screen.queryByRole("heading", { name: "Evidence" }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("link", { name: "Download Evidence" }),
    ).not.toBeInTheDocument();
  });
  it("refuses to highlight mismatched target responses", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) =>
        response(
          url.endsWith(`/${attachmentId}`)
            ? { ...attachment, id: "c".repeat(32) }
            : { attachments: [], nextCursor: null },
        ),
      ),
    );
    render(<Attachments recordId={recordId} targetId={attachmentId} />);
    expect(await screen.findByRole("alert")).toHaveTextContent(
      /could not be verified/,
    );
    expect(
      screen.queryByRole("heading", { name: "Evidence" }),
    ).not.toBeInTheDocument();
  });
});

it("ignores a cancelled target's delayed metadata response after the parent changes", async () => {
  const nextRecordId = "B".repeat(20),
    nextId = "c".repeat(32);
  let resolveOld!: (value: ReturnType<typeof response>) => void;
  const fetcher = vi.fn(async (url: string) => {
    if (url.endsWith(`/${attachmentId}`))
      return new Promise<ReturnType<typeof response>>((resolve) => {
        resolveOld = resolve;
      });
    if (url.endsWith(`/${nextId}`))
      return response({
        ...attachment,
        id: nextId,
        recordId: nextRecordId,
        displayName: "Current document",
      });
    return response({ attachments: [], nextCursor: null });
  });
  vi.stubGlobal("fetch", fetcher);
  const view = render(
    <Attachments recordId={recordId} targetId={attachmentId} />,
  );
  await waitFor(() => expect(fetcher).toHaveBeenCalledTimes(2));
  view.rerender(<Attachments recordId={nextRecordId} targetId={nextId} />);
  await screen.findByRole("heading", { name: "Current document" });
  await act(async () => {
    resolveOld(response(attachment));
  });
  expect(
    screen.getByRole("heading", { name: "Current document" }),
  ).toBeInTheDocument();
  expect(
    screen.queryByRole("heading", { name: "Evidence" }),
  ).not.toBeInTheDocument();
});

it("keeps a useful keyboard focus point when the last document-choice page removes More", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string) =>
      response(
        url.includes("attachments?cursor=")
          ? { attachments: [attachment], nextCursor: null }
          : url.endsWith("/attachments")
            ? { attachments: [], nextCursor: attachmentId }
            : { records: [record], nextCursor: null },
      ),
    ),
  );
  render(<ReferencePicker onSelect={vi.fn()} />);
  fireEvent.click(
    await screen.findByRole("button", {
      name: "Supporting documents for Research paper",
    }),
  );
  const more = await screen.findByRole("button", {
    name: "More document choices",
  });
  more.focus();
  fireEvent.click(more);
  await screen.findByRole("button", { name: "Select document Evidence" });
  await waitFor(() =>
    expect(
      screen.getByRole("heading", {
        name: "Supporting documents for Research paper",
      }),
    ).toHaveFocus(),
  );
});
it("keeps the directory mounted behind the authorized deep-linked record modal", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn().mockResolvedValue(response({ attachments: [], nextCursor: null })),
  );
  render(
    <Library
      initialPage={{ records: [record], nextCursor: null }}
      initialTarget={{
        record,
        attachment: null,
        resolution: {
          availability: "available",
          ref: { type: "academicRecord", id: record.id },
          type: "academicRecord",
          title: record.title,
          status: record.status,
          href: `/library?record=${record.id}`,
        },
      }}
    />,
  );
  const detail = screen.getByRole("complementary", { name: record.title });
  for (const control of [
    screen.getByLabelText("Search your library"),
    screen.getByRole("heading", { name: "Your records" }),
    screen.getByRole("navigation", { name: "Record pages" }),
    screen.getByRole("region", { name: "Academic records" }),
  ]) {
    expect(
      control.compareDocumentPosition(detail) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  }
  expect(
    screen.getByRole("heading", { name: record.title, level: 2 }),
  ).toHaveFocus();
  expect(
    screen.getByRole("complementary", { name: record.title }),
  ).toBeInTheDocument();
  expect(
    screen.queryByRole("button", { name: "Find a Record or Document" }),
  ).not.toBeInTheDocument();
});
