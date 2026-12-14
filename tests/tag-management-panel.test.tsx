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
import { TagManager } from "@/features/tags/tag-manager";
import { ToastProvider } from "@/components/shared/toast-provider";
const first = {
  id: "A".repeat(20),
  name: "Research",
  normalizedName: "research",
  status: "active",
  createdAt: "2026-10-21T12:00:00Z",
  updatedAt: "2026-10-21T12:00:00Z",
};
const second = { ...first, id: "B".repeat(20), name: "Teaching" };
const result = (value: unknown, ok = true) => ({ ok, json: async () => value });
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  history.replaceState({}, "", "/library/tags");
});
function setup(
  write?: (body: { name: string }, url: string) => Promise<unknown>,
) {
  let tags = [first, second];
  const fetcher = vi.fn(async (url: string, options?: RequestInit) => {
    if (options?.method) {
      const body = JSON.parse(options.body as string);
      if (write) return write(body, url);
      const saved = { ...first, ...body };
      tags = [saved, second];
      return result(saved);
    }
    return result({ tags, nextCursor: null });
  });
  vi.stubGlobal("fetch", fetcher);
  render(
    <ToastProvider>
      <TagManager />
    </ToastProvider>,
  );
  return fetcher;
}
it("creates/reuses a normalized name and retains its confirmed ID for subsequent saves", async () => {
  const fetcher = setup();
  fireEvent.click(await screen.findByRole("button", { name: "Add Tag" }));
  fireEvent.change(screen.getByLabelText("New tag name"), {
    target: { value: "  Research  " },
  });
  fireEvent.click(screen.getByRole("button", { name: "Create tag" }));
  await screen.findByLabelText("Rename tag");
  expect(
    fetcher.mock.calls.find(([, o]) => o?.method === "POST")?.[1]?.body,
  ).toBe(JSON.stringify({ name: "Research" }));
  fireEvent.change(screen.getByLabelText("Rename tag"), {
    target: { value: "Scholarship" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Save" }));
  await waitFor(() =>
    expect(
      fetcher.mock.calls.some(
        ([url, o]) => url === `/api/tags/${first.id}` && o?.method === "PATCH",
      ),
    ).toBe(true),
  );
  expect(
    fetcher.mock.calls.filter(([, o]) => o?.method === "POST"),
  ).toHaveLength(1);
});
it("guards selection and close with Keep, Discard and successful Save & Exit", async () => {
  const fetcher = setup();
  fireEvent.click(
    await screen.findByRole("button", { name: "Rename Research" }),
  );
  fireEvent.change(screen.getByLabelText("Rename tag"), {
    target: { value: "Draft" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Rename Teaching" }));
  fireEvent.click(screen.getByRole("button", { name: "Keep Editing" }));
  expect(screen.getByLabelText("Rename tag")).toHaveValue("Draft");
  fireEvent.click(screen.getByRole("button", { name: "Rename Teaching" }));
  fireEvent.click(
    within(screen.getByRole("dialog")).getByRole("button", {
      name: "Save & Exit",
    }),
  );
  await waitFor(() =>
    expect(screen.getByLabelText("Rename tag")).toHaveValue("Teaching"),
  );
  expect(
    fetcher.mock.calls.some(
      ([url, o]) =>
        url === `/api/tags/${first.id}` &&
        o?.body === JSON.stringify({ name: "Draft" }),
    ),
  ).toBe(true);
  fireEvent.change(screen.getByLabelText("Rename tag"), {
    target: { value: "Unsaved" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Close working panel" }));
  fireEvent.click(screen.getByRole("button", { name: "Discard Changes" }));
  expect(screen.queryByLabelText("Rename tag")).not.toBeInTheDocument();
});
it("guards prefix/status changes and preserves the requested filter after save", async () => {
  const fetcher = setup();
  fireEvent.click(
    await screen.findByRole("button", { name: "Rename Research" }),
  );
  fireEvent.change(screen.getByLabelText("Rename tag"), {
    target: { value: "Draft" },
  });
  fireEvent.change(screen.getByLabelText("Status"), {
    target: { value: "archived" },
  });
  expect(screen.getByLabelText("Status")).toHaveValue("all");
  fireEvent.click(
    within(screen.getByRole("dialog")).getByRole("button", {
      name: "Save & Exit",
    }),
  );
  await waitFor(() =>
    expect(screen.getByLabelText("Status")).toHaveValue("archived"),
  );
  await waitFor(() =>
    expect(
      fetcher.mock.calls.some(
        ([url]) => url.includes("status=archived") && !url.includes("cursor="),
      ),
    ).toBe(true),
  );
});
it("retains drafts after validation/collision failure and permits retry", async () => {
  let fail = true;
  const fetcher = setup(async (body) =>
    fail
      ? result({ error: "A tag already uses that name." }, false)
      : result({ ...first, ...body }),
  );
  fireEvent.click(
    await screen.findByRole("button", { name: "Rename Research" }),
  );
  fireEvent.change(screen.getByLabelText("Rename tag"), {
    target: { value: " " },
  });
  fireEvent.click(screen.getByRole("button", { name: "Save & Exit" }));
  expect(await screen.findAllByRole("alert")).not.toHaveLength(0);
  expect(fetcher.mock.calls.some(([, o]) => o?.method)).toBe(false);
  fireEvent.click(screen.getByRole("button", { name: "Keep Editing" }));
  fireEvent.change(screen.getByLabelText("Rename tag"), {
    target: { value: "Collision" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Save & Exit" }));
  await waitFor(() =>
    expect(screen.getByRole("dialog")).toHaveTextContent("already uses"),
  );
  expect(screen.getByLabelText("Rename tag")).toHaveValue("Collision");
  fail = false;
  fireEvent.click(
    within(screen.getByRole("dialog")).getByRole("button", {
      name: "Save & Exit",
    }),
  );
  await waitFor(() =>
    expect(screen.queryByLabelText("Rename tag")).not.toBeInTheDocument(),
  );
});
it("blocks duplicate submissions while saving", async () => {
  let finish!: (value: unknown) => void;
  const fetcher = setup(
    () =>
      new Promise((resolve) => {
        finish = resolve;
      }),
  );
  fireEvent.click(
    await screen.findByRole("button", { name: "Rename Research" }),
  );
  fireEvent.change(screen.getByLabelText("Rename tag"), {
    target: { value: "Saved" },
  });
  const form = screen.getByLabelText("Rename tag").closest("form")!;
  fireEvent.submit(form);
  fireEvent.submit(form);
  expect(fetcher.mock.calls.filter(([, o]) => o?.method)).toHaveLength(1);
  expect(
    screen.getByRole("button", { name: "Close working panel" }),
  ).toBeDisabled();
  await act(async () => finish(result({ ...first, name: "Saved" })));
  await screen.findByText("Tag saved.");
});
it("treats failed refresh after confirmed save as saved, not a retryable write", async () => {
  let reads = 0;
  const fetcher = vi.fn(async (_url: string, options?: RequestInit) =>
    options?.method
      ? result(first)
      : ++reads === 1
        ? result({ tags: [first], nextCursor: null })
        : result({ error: "Unavailable" }, false),
  );
  vi.stubGlobal("fetch", fetcher);
  render(
    <ToastProvider>
      <TagManager />
    </ToastProvider>,
  );
  fireEvent.click(
    await screen.findByRole("button", { name: "Rename Research" }),
  );
  fireEvent.change(screen.getByLabelText("Rename tag"), {
    target: { value: "Saved" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Save" }));
  await screen.findByText("Tag saved.");
  expect(
    within(screen.getByRole("region", { name: "Tag directory" })).getByRole(
      "alert",
    ),
  ).toHaveTextContent("list could not refresh");
  fireEvent.click(screen.getByRole("button", { name: "Close working panel" }));
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  expect(fetcher.mock.calls.filter(([, o]) => o?.method)).toHaveLength(1);
  expect(
    screen.getByRole("button", { name: "Retry loading tags" }),
  ).toBeEnabled();
});

it("guards archive with the existing draft and writes only registry status", async () => {
  const fetcher = setup();
  fireEvent.click(
    await screen.findByRole("button", { name: "Rename Research" }),
  );
  fireEvent.change(screen.getByLabelText("Rename tag"), {
    target: { value: "Unsaved" },
  });
  fireEvent.click(screen.getByLabelText("More actions for Research"));
  fireEvent.click(screen.getByRole("button", { name: "Archive Research" }));
  fireEvent.click(screen.getByRole("button", { name: "Keep Editing" }));
  expect(fetcher.mock.calls.some(([, options]) => options?.method)).toBe(false);
  fireEvent.click(screen.getByLabelText("More actions for Research"));
  fireEvent.click(screen.getByRole("button", { name: "Archive Research" }));
  fireEvent.click(screen.getByRole("button", { name: "Discard Changes" }));
  await screen.findByText("Archived");
  fireEvent.click(screen.getByLabelText("More actions for Research"));
  expect(
    screen.getByRole("button", { name: "Restore Research" }),
  ).toBeVisible();
  expect(
    fetcher.mock.calls
      .filter(([, options]) => options?.method)
      .map(([url, options]) => [url, JSON.parse(options!.body as string)]),
  ).toEqual([[`/api/tags/${first.id}`, { status: "archived" }]]);
});

it("delegates supported contextual navigation to the shared draft guard", async () => {
  const { requestPanelNavigation } =
    await import("@/components/shared/use-panel-draft");
  const proceed = vi.fn();
  setup();
  fireEvent.click(
    await screen.findByRole("button", { name: "Rename Research" }),
  );
  fireEvent.change(screen.getByLabelText("Rename tag"), {
    target: { value: "Draft" },
  });
  act(() => {
    expect(requestPanelNavigation(proceed)).toBe(false);
  });
  expect(proceed).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "Discard Changes" }));
  expect(proceed).toHaveBeenCalledTimes(1);
  expect(screen.queryByLabelText("Rename tag")).not.toBeInTheDocument();
});

it("uses the shared secondary disclosure with Escape and focus restoration", async () => {
  setup();
  await screen.findByRole("button", { name: "Rename Research" });
  const toggle = screen.getByLabelText("More actions for Research");
  expect(toggle.closest("details")).not.toHaveAttribute("open");
  fireEvent.click(toggle);
  const archive = screen.getByRole("button", { name: "Archive Research" });
  archive.focus();
  fireEvent.keyDown(archive, { key: "Escape" });
  expect(toggle.closest("details")).not.toHaveAttribute("open");
  expect(toggle).toHaveFocus();
  fireEvent.click(toggle);
  expect(
    screen.getByRole("button", { name: "Archive Research" }),
  ).toBeVisible();
  fireEvent.pointerDown(document.body);
  expect(toggle.closest("details")).not.toHaveAttribute("open");
});

it("keeps the name primary and groups real status/timestamps without redundant headings", async () => {
  setup();
  fireEvent.click(
    await screen.findByRole("button", { name: "Rename Research" }),
  );
  const panel = screen.getByRole("complementary", { name: "Edit tag" });
  expect(within(panel).queryByText("Tag information")).not.toBeInTheDocument();
  expect(within(panel).getByLabelText("Rename tag")).toHaveFocus();
  expect(within(panel).getByText("Created")).toBeVisible();
  expect(within(panel).getByText("Updated")).toBeVisible();
  expect(within(panel).getByText("Active")).toBeVisible();
  expect(within(panel).getByRole("button", { name: "Save" })).toBeEnabled();
  expect(
    within(panel).queryByRole("button", { name: "Save name" }),
  ).not.toBeInTheDocument();
});
