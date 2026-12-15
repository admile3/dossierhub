// @vitest-environment jsdom
import "./helpers/native-dialog";
import { afterEach, expect, it, vi } from "vitest";
import { useState } from "react";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import "@testing-library/jest-dom/vitest";
import { TagPicker } from "@/features/tags/tag-picker";
import { TagManager } from "@/features/tags/tag-manager";
import { RecordForm } from "@/features/library/record-form";
import { Library } from "@/features/library/library";
import type { TagLabel } from "@/schemas/tag";
import { ToastProvider } from "@/components/shared/toast-provider";
const tag = {
  id: "T".repeat(20),
  name: "Science",
  normalizedName: "science",
  status: "active",
  createdAt: "2026-10-21T12:00:00Z",
  updatedAt: "2026-10-21T12:00:00Z",
};
const result = (body: unknown, ok = true) => ({ ok, json: async () => body });
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});
it("selects with the keyboard, avoids duplicates, removes chips and preserves archived labels", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn().mockResolvedValue(result({ tags: [tag], nextCursor: null })),
  );
  function Harness() {
    const [value, setValue] = useState<TagLabel[]>([
      { ...tag, id: "A".repeat(20), name: "Earlier", status: "archived" },
    ]);
    return <TagPicker value={value} onChange={setValue} />;
  }
  render(<Harness />);
  expect(screen.getByText(/Earlier/)).toHaveTextContent("archived");
  const input = screen.getByRole("combobox", { name: "Tags" });
  fireEvent.focus(input);
  await screen.findByRole("option", { name: "Science" });
  fireEvent.keyDown(input, { key: "ArrowDown" });
  fireEvent.keyDown(input, { key: "Enter" });
  expect(
    screen.getByRole("button", { name: "Remove tag Science" }),
  ).toBeInTheDocument();
  fireEvent.focus(input);
  await waitFor(() =>
    expect(
      screen.queryByRole("option", { name: "Science" }),
    ).not.toBeInTheDocument(),
  );
  fireEvent.click(screen.getByRole("button", { name: "Remove tag Science" }));
  expect(
    screen.queryByRole("button", { name: "Remove tag Science" }),
  ).not.toBeInTheDocument();
  fireEvent.keyDown(input, { key: "Escape" });
  expect(input).toHaveAttribute("aria-expanded", "false");
});
it("stages a reusable tag in the record draft, then submits only IDs on explicit save", async () => {
  const fetcher = vi
    .fn()
    .mockImplementation(async (url: string) =>
      url.startsWith("/api/tags?")
        ? result({ tags: [], nextCursor: null })
        : url === "/api/tags"
          ? result(tag)
          : result({ id: "R".repeat(20) }),
    );
  vi.stubGlobal("fetch", fetcher);
  const onSaved = vi.fn().mockResolvedValue(undefined),
    state = vi.fn();
  render(
    <RecordForm onSaved={onSaved} onCancel={vi.fn()} onStateChange={state} />,
  );
  fireEvent.change(screen.getByLabelText("Title (required)"), {
    target: { value: "New record" },
  });
  fireEvent.change(screen.getByLabelText("Accomplishment date (required)"), {
    target: { value: "2026-10-21" },
  });
  fireEvent.click(screen.getByRole("tab", { name: "Tags" }));
  const input = screen.getByRole("combobox", { name: "Tags" });
  fireEvent.focus(input);
  fireEvent.change(input, { target: { value: "Science" } });
  fireEvent.click(
    await screen.findByRole("option", { name: "Create “Science”" }),
  );
  await screen.findByRole("button", { name: "Remove tag Science" });
  expect(
    fetcher.mock.calls.some(([url]) => url.startsWith("/api/academic-records")),
  ).toBe(false);
  expect(onSaved).not.toHaveBeenCalled();
  expect(state.mock.calls.some(([value]) => value.dirty)).toBe(true);
  fireEvent.submit(
    screen.getByRole("button", { name: "Save record" }).closest("form")!,
  );
  await waitFor(() => expect(onSaved).toHaveBeenCalledWith("R".repeat(20)));
  const saved = fetcher.mock.calls.find(
    ([url]) => url === "/api/academic-records",
  )!;
  expect(JSON.parse(saved[1].body as string).tags).toEqual([tag.id]);
});
it("keeps tag creation errors inline and does not submit the parent form on Enter", async () => {
  vi.stubGlobal(
    "fetch",
    vi
      .fn()
      .mockImplementation(async (_url: string, options?: RequestInit) =>
        options?.method === "POST"
          ? result({ error: "That name is archived." }, false)
          : result({ tags: [], nextCursor: null }),
      ),
  );
  const submit = vi.fn();
  render(
    <form onSubmit={submit}>
      <TagPicker value={[]} onChange={vi.fn()} />
    </form>,
  );
  const input = screen.getByRole("combobox", { name: "Tags" });
  fireEvent.change(input, { target: { value: "Science" } });
  fireEvent.keyDown(input, { key: "Enter" });
  expect(submit).not.toHaveBeenCalled();
  fireEvent.click(
    await screen.findByRole("button", { name: "Create “Science”" }),
  );
  expect(await screen.findByRole("alert")).toHaveTextContent("archived");
});
it("management supports rename, archive and restore without rewriting record references", async () => {
  let current = { ...tag };
  const fetcher = vi
    .fn()
    .mockImplementation(async (_url: string, options?: RequestInit) => {
      if (options?.method === "PATCH") {
        const change = JSON.parse(options.body as string);
        current = { ...current, ...change };
        return result(current);
      }
      return result({ tags: [current], nextCursor: null });
    });
  vi.stubGlobal("fetch", fetcher);
  render(
    <ToastProvider>
      <TagManager />
    </ToastProvider>,
  );
  fireEvent.click(
    await screen.findByRole("button", { name: "Rename Science" }),
  );
  fireEvent.change(screen.getByLabelText("Rename tag"), {
    target: { value: "Research" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Save" }));
  await screen.findByRole("button", { name: "Rename Research" });
  fireEvent.click(screen.getByLabelText("More actions for Research"));
  fireEvent.click(screen.getByRole("button", { name: "Archive Research" }));
  await screen.findByText("Archived");
  fireEvent.click(screen.getByLabelText("More actions for Research"));
  fireEvent.click(screen.getByRole("button", { name: "Restore Research" }));
  await screen.findByRole("button", { name: "Rename Research" });
  fireEvent.click(screen.getByLabelText("More actions for Research"));
  expect(
    fetcher.mock.calls
      .filter(([, options]) => options?.method === "PATCH")
      .map(([url]) => url),
  ).toEqual(Array(3).fill(`/api/tags/${tag.id}`));
});
it("Library tag selection resets pagination and combines with existing filters", async () => {
  const fetcher = vi
    .fn()
    .mockImplementation(async (url: string) =>
      url.startsWith("/api/tags?")
        ? result({ tags: [tag], nextCursor: null })
        : result({ records: [], nextCursor: null }),
    );
  vi.stubGlobal("fetch", fetcher);
  render(<Library initialPage={{ records: [], nextCursor: "old-cursor" }} />);
  fireEvent.click(screen.getByRole("button", { name: "Filters" }));
  const input = screen.getByRole("combobox", { name: "Filter by tag" });
  fireEvent.focus(input);
  fireEvent.click(await screen.findByRole("option", { name: "Science" }));
  await waitFor(() =>
    expect(
      fetcher.mock.calls.some(([url]) => url.includes(`tag=${tag.id}`)),
    ).toBe(true),
  );
  const call = fetcher.mock.calls.find(([url]) =>
    url.startsWith("/api/academic-records?"),
  )!;
  expect(call[0]).toContain("status=active");
  expect(call[0]).not.toContain("cursor=");
  expect(
    within(screen.getByRole("region", { name: "Academic records" })).getByRole(
      "link",
      { name: "Manage tags" },
    ),
  ).toHaveAttribute("href", "/library/tags");
});
it("management appends a bounded page and resets it for prefix/status changes", async () => {
  const fetcher = vi.fn().mockImplementation(async (url: string) => {
    const params = new URL(url, "http://localhost").searchParams;
    if (params.get("q")) return result({ tags: [], nextCursor: null });
    return result(
      params.get("cursor")
        ? {
            tags: [{ ...tag, id: "B".repeat(20), name: "Secondary" }],
            nextCursor: null,
          }
        : { tags: [tag], nextCursor: "next" },
    );
  });
  vi.stubGlobal("fetch", fetcher);
  render(<TagManager />);
  fireEvent.click(
    await screen.findByRole("button", { name: "Load more tags" }),
  );
  await screen.findByRole("button", { name: "Rename Secondary" });
  fireEvent.change(screen.getByLabelText("Find tags by name"), {
    target: { value: "Missing" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Search" }));
  await screen.findByText("No tags match this view.");
  expect(
    screen.queryByRole("button", { name: "Rename Secondary" }),
  ).not.toBeInTheDocument();
  fireEvent.change(screen.getByLabelText("Status"), {
    target: { value: "archived" },
  });
  await waitFor(() =>
    expect(
      fetcher.mock.calls.some(
        ([url]) =>
          url.includes("status=archived") &&
          url.includes("q=Missing") &&
          !url.includes("cursor="),
      ),
    ).toBe(true),
  );
});

it("rename focuses/selects the current name, Escape cancels without saving and submission preserves collision errors", async () => {
  const fetcher = vi
    .fn()
    .mockImplementation(async (_url: string, options?: RequestInit) =>
      options?.method === "PATCH"
        ? result({ error: "A tag already uses that name." }, false)
        : result({ tags: [tag], nextCursor: null }),
    );
  vi.stubGlobal("fetch", fetcher);
  render(<TagManager />);
  fireEvent.click(
    await screen.findByRole("button", { name: "Rename Science" }),
  );
  const input = screen.getByLabelText("Rename tag") as HTMLInputElement;
  expect(input).toHaveFocus();
  expect(input.selectionStart).toBe(0);
  expect(input.selectionEnd).toBe(tag.name.length);
  fireEvent.change(input, { target: { value: "Draft" } });
  expect(input).toHaveValue("Draft");
  fireEvent.keyDown(input, { key: "Escape" });
  fireEvent.click(screen.getByRole("button", { name: "Discard Changes" }));
  expect(screen.queryByLabelText("Rename tag")).not.toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Rename Science" })).toHaveFocus();
  expect(
    fetcher.mock.calls.some(([, options]) => options?.method === "PATCH"),
  ).toBe(false);
  fireEvent.click(screen.getByRole("button", { name: "Rename Science" }));
  fireEvent.change(screen.getByLabelText("Rename tag"), {
    target: { value: "Collision" },
  });
  fireEvent.submit(screen.getByLabelText("Rename tag").closest("form")!);
  expect(await screen.findByRole("alert")).toHaveTextContent("already uses");
  expect(screen.getByLabelText("Rename tag")).toHaveValue("Collision");
  fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
  fireEvent.click(screen.getByRole("button", { name: "Discard Changes" }));
  expect(screen.getByRole("button", { name: "Rename Science" })).toHaveFocus();
});

it("supports explicit draft-only keyboard creation and suppresses normalized duplicates", async () => {
  const create = vi.fn((name: string) => ({
    id: `draft:${name.toLowerCase()}`,
    name,
    status: "active" as const,
  }));
  const fetcher = vi
    .fn()
    .mockResolvedValue(result({ tags: [], nextCursor: null }));
  vi.stubGlobal("fetch", fetcher);
  function Harness() {
    const [value, setValue] = useState<TagLabel[]>([]);
    return (
      <TagPicker
        value={value}
        onChange={setValue}
        onCreate={create}
        stagedIds={value.map((tag) => tag.id)}
      />
    );
  }
  render(<Harness />);
  const input = screen.getByRole("combobox", { name: "Tags" });
  fireEvent.change(input, { target: { value: "  Service   Plan " } });
  await screen.findByRole("option", { name: "Create “Service Plan”" });
  expect(create).not.toHaveBeenCalled();
  fireEvent.keyDown(input, { key: "Enter" });
  await screen.findByRole("button", { name: "Remove tag Service Plan" });
  expect(create).toHaveBeenCalledWith("Service Plan");
  fireEvent.change(input, { target: { value: "service plan" } });
  await waitFor(() =>
    expect(screen.queryByText("Finding tags…")).not.toBeInTheDocument(),
  );
  expect(
    screen.queryByRole("option", { name: /Create/ }),
  ).not.toBeInTheDocument();
  expect(fetcher.mock.calls.every(([, options]) => !options?.method)).toBe(
    true,
  );
  fireEvent.click(
    screen.getByRole("button", { name: "Remove tag Service Plan" }),
  );
  expect(
    screen.queryByRole("button", { name: "Remove tag Service Plan" }),
  ).not.toBeInTheDocument();
});

it("does not offer staged creation or assignment of an equivalent archived tag", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn().mockResolvedValue(
      result({
        tags: [
          {
            ...tag,
            name: "Science",
            normalizedName: "science",
            status: "archived",
          },
        ],
        nextCursor: null,
      }),
    ),
  );
  render(
    <TagPicker
      value={[]}
      onChange={() => {}}
      onCreate={(name) => ({ id: "draft:science", name, status: "active" })}
    />,
  );
  fireEvent.change(screen.getByRole("combobox", { name: "Tags" }), {
    target: { value: " SCIENCE " },
  });
  expect(
    await screen.findByText("That tag is archived. Restore it in Manage tags."),
  ).toBeVisible();
  expect(screen.queryByRole("option")).not.toBeInTheDocument();
});
