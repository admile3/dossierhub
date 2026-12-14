// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import "@testing-library/jest-dom/vitest";
import { Attachments } from "@/features/attachments/attachments";
import type { Attachment } from "@/schemas/attachment";
const recordId = "A".repeat(20),
  id = "a".repeat(32);
const row: Attachment = {
  id,
  recordId,
  displayName: "Evidence",
  filename: "evidence.pdf",
  size: 100,
  mime: "application/pdf",
  state: "ready",
  createdAt: "2026-10-19T12:00:00Z",
  error: null,
};
const response = (body: unknown, ok = true) => ({ ok, json: async () => body });
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});
describe("supporting documents UI", () => {
  it("reports an immediate fetch failure without crashing the attachment view", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(() => {
        throw new Error("Network unavailable");
      }),
    );
    render(<Attachments recordId={recordId} />);
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Network unavailable",
    );
    await waitFor(() =>
      expect(screen.getByRole("status")).not.toHaveTextContent(
        "Loading attachments",
      ),
    );
  });

  it("ignores a previous record's delayed response after cancellation", async () => {
    let resolveOld!: (value: ReturnType<typeof response>) => void;
    const old = new Promise<ReturnType<typeof response>>((resolve) => {
      resolveOld = resolve;
    });
    const fetcher = vi
      .fn()
      .mockReturnValueOnce(old)
      .mockResolvedValue(
        response({
          attachments: [{ ...row, displayName: "Current evidence" }],
          nextCursor: null,
        }),
      );
    vi.stubGlobal("fetch", fetcher);
    const view = render(<Attachments recordId={recordId} />);
    expect(screen.getByRole("status")).toHaveTextContent("Loading attachments");
    view.rerender(<Attachments recordId={"B".repeat(20)} />);
    await screen.findByRole("heading", { name: "Current evidence" });
    expect(fetcher.mock.calls[0][1].signal.aborted).toBe(true);
    await act(async () => {
      resolveOld(response({ attachments: [row], nextCursor: null }));
    });
    expect(
      screen.getByRole("heading", { name: "Current evidence" }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("heading", { name: "Evidence" }),
    ).not.toBeInTheDocument();
  });

  it("lists private record-bound actions without permanent storage URLs", async () => {
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockResolvedValue(response({ attachments: [row], nextCursor: null })),
    );
    render(<Attachments recordId={recordId} />);
    const link = await screen.findByRole("link", { name: "Download Evidence" });
    expect(link).toHaveAttribute(
      "href",
      `/api/academic-records/${recordId}/attachments/${id}/content?mode=download`,
    );
    expect(screen.getByRole("link", { name: "View Evidence" })).toHaveAttribute(
      "rel",
      "noopener noreferrer",
    );
  });
  it("requires delete confirmation and does not send requests on cancel", async () => {
    const fetcher = vi
      .fn()
      .mockResolvedValue(response({ attachments: [row], nextCursor: null }));
    vi.stubGlobal("fetch", fetcher);
    const confirm = vi.spyOn(window, "confirm").mockReturnValue(false);
    render(<Attachments recordId={recordId} />);
    fireEvent.click(await screen.findByLabelText("More actions for Evidence"));
    fireEvent.click(
      await screen.findByRole("button", { name: "Delete Evidence" }),
    );
    expect(confirm).toHaveBeenCalledWith(
      expect.stringContaining("cannot be undone"),
    );
    expect(
      fetcher.mock.calls.filter((call) => call[1]?.method === "DELETE"),
    ).toHaveLength(0);
  });
  it("deletes after confirmation and refreshes the list with clear success", async () => {
    let deleted = false;
    vi.spyOn(window, "confirm").mockReturnValue(true);
    vi.stubGlobal(
      "fetch",
      vi.fn().mockImplementation(async (_url, options) => {
        if (options?.method === "DELETE") {
          deleted = true;
          return response({ ok: true });
        }
        return response({
          attachments: deleted ? [] : [row],
          nextCursor: null,
        });
      }),
    );
    render(<Attachments recordId={recordId} />);
    fireEvent.click(await screen.findByLabelText("More actions for Evidence"));
    fireEvent.click(
      await screen.findByRole("button", { name: "Delete Evidence" }),
    );
    expect(await screen.findByText("Attachment deleted.")).toBeInTheDocument();
    await waitFor(() =>
      expect(
        screen.queryByRole("link", { name: "Download Evidence" }),
      ).not.toBeInTheDocument(),
    );
  });
  it("renames metadata through the protected endpoint", async () => {
    let label = "Evidence";
    const fetcher = vi.fn().mockImplementation(async (_url, options) => {
      if (options?.method === "PATCH") {
        label = JSON.parse(options.body).displayName;
        return response({ ok: true });
      }
      return response({
        attachments: [{ ...row, displayName: label }],
        nextCursor: null,
      });
    });
    vi.stubGlobal("fetch", fetcher);
    render(<Attachments recordId={recordId} />);
    fireEvent.click(await screen.findByLabelText("More actions for Evidence"));
    fireEvent.click(
      await screen.findByRole("button", { name: "Rename Evidence" }),
    );
    fireEvent.change(screen.getByLabelText("Attachment name"), {
      target: { value: "New evidence" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Save name" }));
    await screen.findByRole("heading", { name: "New evidence" });
    expect(
      fetcher.mock.calls.find((call) => call[1]?.method === "PATCH")?.[1].body,
    ).toBe(JSON.stringify({ displayName: "New evidence" }));
  });
  it("supports multiple direct uploads followed by server verification", async () => {
    let count = 0;
    const rows: Attachment[] = [];
    const fetcher = vi.fn().mockImplementation(async (url, options) => {
      if (url === "https://storage.googleapis.com/upload") return response({});
      if (options?.method === "POST" && url.endsWith("/complete")) {
        rows.push({
          ...row,
          id: String(count).padStart(32, "a"),
          displayName: `Evidence ${count}`,
        });
        return response({ ok: true });
      }
      if (options?.method === "POST") {
        count++;
        return response({
          id: String(count).padStart(32, "a"),
          upload: {
            url: "https://storage.googleapis.com/upload",
            fields: { policy: "signed", key: "server-selected" },
          },
        });
      }
      return response({ attachments: [...rows], nextCursor: null });
    });
    vi.stubGlobal("fetch", fetcher);
    render(<Attachments recordId={recordId} />);
    await waitFor(() =>
      expect(
        screen.getByRole("button", { name: "Upload files" }),
      ).toBeEnabled(),
    );
    const files = [
      new File(["%PDF-1.7"], "one.pdf"),
      new File(["%PDF-1.7"], "two.pdf"),
    ];
    fireEvent.change(screen.getByLabelText("Choose supporting documents"), {
      target: { files },
    });
    fireEvent.click(screen.getByRole("button", { name: "Upload files" }));
    expect(
      await screen.findByText("Attachments uploaded and verified."),
    ).toBeInTheDocument();
    expect(
      fetcher.mock.calls.filter(
        (call) => call[0] === "https://storage.googleapis.com/upload",
      ),
    ).toHaveLength(2);
    expect(
      fetcher.mock.calls.filter((call) => call[0].endsWith("/complete")),
    ).toHaveLength(2);
    const transfer = fetcher.mock.calls.find(
      (call) => call[0] === "https://storage.googleapis.com/upload",
    )?.[1];
    expect(transfer.credentials).toBe("omit");
    expect(transfer.body.get("policy")).toBe("signed");
  });
  it("reports unsupported files before issuing an upload grant", async () => {
    const fetcher = vi
      .fn()
      .mockResolvedValue(response({ attachments: [], nextCursor: null }));
    vi.stubGlobal("fetch", fetcher);
    render(<Attachments recordId={recordId} />);
    await waitFor(() =>
      expect(
        screen.getByRole("button", { name: "Upload files" }),
      ).toBeEnabled(),
    );
    fireEvent.change(screen.getByLabelText("Choose supporting documents"), {
      target: { files: [new File(["bad"], "payload.exe")] },
    });
    expect(await screen.findByRole("alert")).toHaveTextContent("Choose PDF");
    expect(
      fetcher.mock.calls.filter((call) => call[1]?.method === "POST"),
    ).toHaveLength(0);
  });
  it("retains incomplete transfer rows and offers verification/deletion recovery", async () => {
    let pending = false;
    vi.stubGlobal(
      "fetch",
      vi.fn().mockImplementation(async (url, options) => {
        if (url === "https://storage.googleapis.com/upload")
          return response({}, false);
        if (options?.method === "POST") {
          pending = true;
          return response({
            id,
            upload: {
              url: "https://storage.googleapis.com/upload",
              fields: {},
            },
          });
        }
        return response({
          attachments: pending ? [{ ...row, state: "pending" }] : [],
          nextCursor: null,
        });
      }),
    );
    render(<Attachments recordId={recordId} />);
    await waitFor(() =>
      expect(
        screen.getByRole("button", { name: "Upload files" }),
      ).toBeEnabled(),
    );
    fireEvent.change(screen.getByLabelText("Choose supporting documents"), {
      target: { files: [new File(["%PDF-1.7"], "one.pdf")] },
    });
    fireEvent.click(screen.getByRole("button", { name: "Upload files" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "incomplete upload is tracked",
    );
    fireEvent.click(await screen.findByLabelText("More actions for Evidence"));
    expect(
      await screen.findByRole("button", {
        name: "Retry verification Evidence",
      }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("link", { name: "Download Evidence" }),
    ).not.toBeInTheDocument();
  });
});
it("keeps primary actions visible and supports closing the secondary disclosure with Escape and outside clicks", async () => {
  vi.stubGlobal(
    "fetch",
    vi
      .fn()
      .mockResolvedValue(response({ attachments: [row], nextCursor: null })),
  );
  render(<Attachments recordId={recordId} />);
  expect(
    await screen.findByRole("link", { name: "Download Evidence" }),
  ).toBeVisible();
  expect(
    screen.getByRole("button", { name: "Rename Evidence" }),
  ).not.toBeVisible();
  const trigger = screen.getByLabelText("More actions for Evidence");
  fireEvent.click(trigger);
  const rename = screen.getByRole("button", { name: "Rename Evidence" });
  rename.focus();
  fireEvent.keyDown(rename, { key: "Escape" });
  expect(trigger).toHaveFocus();
  expect(
    screen.getByRole("button", { name: "Rename Evidence" }),
  ).not.toBeVisible();
  fireEvent.click(trigger);
  fireEvent.pointerDown(document.body);
  expect(
    screen.getByRole("button", { name: "Rename Evidence" }),
  ).not.toBeVisible();
});
it("keeps full separator-delimited filenames accessible and unchanged during rename", async () => {
  const name = "ArMi_PopGrant_2026.pdf";
  vi.stubGlobal(
    "fetch",
    vi.fn().mockResolvedValue(
      response({
        attachments: [{ ...row, displayName: name, filename: name }],
        nextCursor: null,
      }),
    ),
  );
  render(<Attachments recordId={recordId} />);
  const heading = await screen.findByRole("heading", { name });
  expect(heading.textContent).toBe(name);
  expect(heading.querySelectorAll("wbr").length).toBeGreaterThan(0);
  fireEvent.click(screen.getByLabelText(`More actions for ${name}`));
  fireEvent.click(screen.getByRole("button", { name: `Rename ${name}` }));
  expect(screen.getByLabelText("Attachment name")).toHaveValue(name);
});
