// @vitest-environment jsdom
import "./helpers/native-dialog";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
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
const state = vi.hoisted(() => ({ parameters: "", push: vi.fn() }));
vi.mock("next/navigation", () => ({
  useSearchParams: () => new URLSearchParams(state.parameters),
  useRouter: () => ({ push: state.push }),
}));
import { UniversalSearch } from "@/features/search/universal-search";
const row = {
  type: "academicRecord",
  id: "R".repeat(20),
  title: "Research result",
  href: `/library?record=${"R".repeat(20)}`,
  category: "publication",
  status: "active",
  context: "University of Kentucky",
  tags: [],
};
const page = {
  results: [row],
  nextCursor: null,
  scanned: 25,
  phase: "active",
  unresolvedTags: [],
};
const response = (data: unknown, ok = true) => ({ ok, json: async () => data });
beforeEach(() => {
  window.history.replaceState({}, "", "/search");
  vi.spyOn(window, "scrollTo").mockImplementation(() => {});
  state.parameters = "";
  state.push.mockReset();
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});
it.each(["", "q=+++"])(
  "has a useful initial state without querying the collection: %s",
  (parameters) => {
    state.parameters = parameters;
    const fetcher = vi.fn();
    vi.stubGlobal("fetch", fetcher);
    render(<UniversalSearch />);
    expect(
      screen.getByRole("heading", { name: "Universal Search" }),
    ).toBeInTheDocument();
    expect(fetcher).not.toHaveBeenCalled();
  },
);
it("loads encoded tag URLs, exposes existing deep links and restores state on URL changes", async () => {
  state.parameters = "q=%23Psych102&status=all";
  const fetcher = vi.fn().mockResolvedValue(response(page));
  vi.stubGlobal("fetch", fetcher);
  const view = render(<UniversalSearch />);
  expect(
    await screen.findByRole("link", { name: /Research result/ }),
  ).toHaveAttribute("href", row.href);
  expect(
    screen.getByRole("combobox", { name: "Search records or use #tag" }),
  ).toHaveValue("#Psych102");
  expect(
    screen.getByRole("combobox", { name: "Search records or use #tag" }),
  ).toHaveAccessibleDescription(/Academic records only/);
  expect(
    screen.getByRole("list", { name: "Search results" }),
  ).toHaveTextContent(row.context);
  expect(screen.getByLabelText("Record status")).toHaveValue("all");
  expect(fetcher.mock.calls[0][0]).toContain("q=%23Psych102");
  state.parameters = "q=older&status=archived&category=research";
  view.rerender(<UniversalSearch />);
  expect(
    screen.getByRole("combobox", { name: "Search records or use #tag" }),
  ).toHaveValue("older");
  expect(screen.getByLabelText("Record status")).toHaveValue("archived");
  await waitFor(() =>
    expect(fetcher.mock.calls.some(([url]) => url.includes("q=older"))).toBe(
      true,
    ),
  );
});
it("offers archived registry suggestions with keyboard completion, encoding names without submitting on every keystroke", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn().mockResolvedValue(
      response({
        tags: [
          {
            id: "T".repeat(20),
            name: "Public Engagement",
            status: "archived",
          },
        ],
        nextCursor: null,
      }),
    ),
  );
  render(<UniversalSearch />);
  const input = screen.getByRole("combobox", {
    name: "Search records or use #tag",
  });
  fireEvent.change(input, { target: { value: "#Pub" } });
  await screen.findByRole("option", { name: "Public Engagement (archived)" });
  expect(state.push).not.toHaveBeenCalled();
  fireEvent.keyDown(input, { key: "ArrowDown" });
  fireEvent.keyDown(input, { key: "Enter" });
  expect(input).toHaveValue('#"Public Engagement" ');
  fireEvent.submit(screen.getByRole("form", { name: "Universal search" }));
  expect(state.push).toHaveBeenCalledWith(
    "/search?q=%23%22Public+Engagement%22",
  );
  fireEvent.change(input, { target: { value: "#Public" } });
  fireEvent.keyDown(input, { key: "Escape" });
  expect(input).toHaveAttribute("aria-expanded", "false");
});
it("keeps incomplete empty segments honest and appends continuation results", async () => {
  state.parameters = "q=rare";
  vi.stubGlobal(
    "fetch",
    vi
      .fn()
      .mockResolvedValueOnce(
        response({ ...page, results: [], scanned: 200, nextCursor: "next" }),
      )
      .mockResolvedValueOnce(response(page)),
  );
  render(<UniversalSearch />);
  await screen.findByRole("heading", {
    name: "No matches in the records checked",
  });
  expect(
    screen.getByText(/additional records have not been checked/),
  ).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Continue search" }));
  await screen.findByRole("link", { name: /Research result/ });
  expect(screen.getByText(/not globally ranked/)).toBeInTheDocument();
});
it("shows unresolved tags and recoverable failures without claiming successful empty data", async () => {
  state.parameters = "q=%23unknown";
  vi.stubGlobal(
    "fetch",
    vi
      .fn()
      .mockResolvedValueOnce(
        response({ error: "Temporarily unavailable" }, false),
      )
      .mockResolvedValueOnce(
        response({
          ...page,
          results: [],
          scanned: 0,
          unresolvedTags: ["unknown"],
        }),
      ),
  );
  render(<UniversalSearch />);
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "Temporarily unavailable",
  );
  fireEvent.click(screen.getByRole("button", { name: "Retry search" }));
  await screen.findByRole("heading", { name: "Registered tag not found" });
});

const record = {
  ...row,
  ownerUid: "owner",
  schemaVersion: 1,
  description: "Study",
  organization: "University",
  accomplishmentDate: "2026-10-20",
  startDate: "",
  endDate: "",
  collaborators: [],
  externalUrl: "",
  createdAt: "2026-10-20T10:00:00Z",
  updatedAt: "2026-10-20T10:00:00Z",
};
function previewFetch() {
  let searches = 0;
  const fetcher = vi.fn(async (url: string) => {
    if (url.startsWith("/api/search?")) {
      searches++;
      return response(
        searches === 1
          ? { ...page, nextCursor: "next" }
          : {
              ...page,
              results: [{ ...row, id: "S".repeat(20), title: "Second result" }],
            },
      );
    }
    if (url.includes("/attachments"))
      return response({ attachments: [], nextCursor: null });
    return response(record);
  });
  vi.stubGlobal("fetch", fetcher);
  return fetcher;
}
it("opens the shared modal, retains filters and continuation results after close, and restores focus and scroll", async () => {
  state.parameters = "q=research&category=publication&status=all";
  window.history.replaceState({}, "", `/search?${state.parameters}`);
  const fetcher = previewFetch();
  render(<UniversalSearch />);
  fireEvent.click(
    await screen.findByRole("button", { name: "Continue search" }),
  );
  await screen.findByRole("link", { name: "Second result" });
  const opener = screen.getByRole("button", { name: "View Research result" });
  vi.spyOn(window, "scrollY", "get").mockReturnValue(350);
  fireEvent.click(opener);
  const modal = await screen.findByRole("dialog", { name: "Research result" });
  expect(
    within(modal).getByRole("heading", {
      name: "Supporting documents and evidence",
    }),
  ).toBeInTheDocument();
  expect(
    within(modal).getByRole("link", { name: "Open in Record Library" }),
  ).toHaveAttribute("href", row.href);
  expect(within(modal).getByText("ACADEMIC RECORD")).toBeInTheDocument();
  const footerActions = modal.querySelector(".record-footer-actions")!;
  expect(
    within(footerActions as HTMLElement).getByRole("link", {
      name: "Open in Record Library",
    }),
  ).toHaveClass("button");
  expect(
    within(footerActions as HTMLElement).getByRole("link", {
      name: "Open in Record Library",
    }),
  ).not.toHaveClass("button-secondary");
  expect(footerActions.children[0]).toHaveTextContent("Close");
  expect(footerActions.children[1]).toHaveTextContent("Open in Record Library");
  expect(modal.querySelector(".record-footer-timestamps")).toHaveTextContent(
    "Created:",
  );
  expect(location.pathname).toBe("/search");
  expect(new URLSearchParams(location.search).get("record")).toBe(row.id);
  fireEvent.click(within(modal).getByRole("button", { name: "Close" }));
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  expect(
    screen.getByRole("link", { name: "Second result" }),
  ).toBeInTheDocument();
  expect(location.search).toBe("?" + state.parameters);
  expect(opener).toHaveFocus();
  expect(window.scrollTo).toHaveBeenCalledWith({
    top: 350,
    behavior: "instant",
  });
  expect(
    fetcher.mock.calls.filter(([url]) => url.startsWith("/api/search?")),
  ).toHaveLength(2);
});
it("restores direct preview URLs and Back/Forward without restarting the mounted search", async () => {
  state.parameters = `q=research&record=${row.id}`;
  window.history.replaceState({}, "", `/search?${state.parameters}`);
  const fetcher = previewFetch();
  const view = render(<UniversalSearch />);
  await screen.findByRole("dialog", { name: "Research result" });
  const navigate = async (parameters: string, index: number) => {
    await act(async () => {
      state.parameters = parameters;
      window.history.replaceState(
        { dossierhubLibraryIndex: index },
        "",
        `/search?${parameters}`,
      );
      window.dispatchEvent(
        new PopStateEvent("popstate", { state: window.history.state }),
      );
    });
    view.rerender(<UniversalSearch />);
  };
  await navigate("q=research", 0);
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  await navigate(`q=research&record=${row.id}`, 1);
  await screen.findByRole("dialog", { name: "Research result" });
  const calls = fetcher.mock.calls.filter(([url]) =>
    url.startsWith("/api/search?"),
  );
  expect(calls).toHaveLength(1);
  expect(calls[0][0]).not.toContain("record=");
});
it.each(["Sign in to continue", "Record unavailable"])(
  "handles protected preview failure: %s",
  async (message) => {
    state.parameters = `q=research&record=${row.id}`;
    window.history.replaceState({}, "", `/search?${state.parameters}`);
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) =>
        url.startsWith("/api/search?")
          ? response(page)
          : response({ error: message }, false),
      ),
    );
    render(<UniversalSearch />);
    expect(await screen.findByRole("alert")).toHaveTextContent(message);
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    fireEvent.click(
      screen.getByRole("button", { name: "Dismiss record message" }),
    );
    expect(location.search).toBe("?q=research");
    expect(
      screen.getByRole("link", { name: "Research result" }),
    ).toBeInTheDocument();
  },
);
it("rejects a malformed preview URL without requesting a record", async () => {
  state.parameters = "q=research&record=bad";
  window.history.replaceState({}, "", `/search?${state.parameters}`);
  const fetcher = previewFetch();
  render(<UniversalSearch />);
  await screen.findByText(/This item link is invalid/);
  expect(
    fetcher.mock.calls.every(([url]) => url.startsWith("/api/search?")),
  ).toBe(true);
});
it("preserves dirty-edit dismissal safeguards in Search and guards the Library destination", async () => {
  state.parameters = "q=research";
  window.history.replaceState({}, "", "/search?q=research");
  previewFetch();
  render(<UniversalSearch />);
  fireEvent.click(
    await screen.findByRole("button", { name: "View Research result" }),
  );
  const modal = await screen.findByRole("dialog", { name: "Research result" });
  fireEvent.click(within(modal).getByRole("button", { name: "Edit record" }));
  fireEvent.change(screen.getByLabelText("Title (required)"), {
    target: { value: "Unsaved title" },
  });
  fireEvent(
    screen.getByRole("dialog"),
    new Event("cancel", { cancelable: true }),
  );
  fireEvent.click(screen.getByRole("button", { name: "Keep Editing" }));
  expect(screen.getByLabelText("Title (required)")).toHaveValue(
    "Unsaved title",
  );
  const destination = screen.getByRole("link", {
    name: "Open in Record Library",
  });
  expect(fireEvent.click(destination)).toBe(false);
  expect(screen.getByRole("button", { name: "Discard Changes" })).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "Keep Editing" }));
  fireEvent.click(screen.getByRole("button", { name: "Close record dialog" }));
  fireEvent.click(screen.getByRole("button", { name: "Discard Changes" }));
  expect(location.search).toBe("?q=research");
});

it("keeps its modal history listener registered across routing-driven renders", async () => {
  state.parameters = "q=research";
  window.history.replaceState({}, "", "/search?q=research");
  const add = vi.spyOn(window, "addEventListener");
  const remove = vi.spyOn(window, "removeEventListener");
  previewFetch();
  const view = render(<UniversalSearch />);
  fireEvent.click(
    await screen.findByRole("button", { name: "View Research result" }),
  );
  await screen.findByRole("dialog", { name: "Research result" });
  state.parameters += `&record=${row.id}`;
  view.rerender(<UniversalSearch />);
  const registrations = add.mock.calls.filter(
    ([event]) => event === "popstate",
  );
  expect(registrations).toHaveLength(1);
  expect(
    remove.mock.calls.filter(([event]) => event === "popstate"),
  ).toHaveLength(0);
  view.unmount();
  expect(remove).toHaveBeenCalledWith("popstate", registrations[0][1], true);
});
it("clears an unsubmitted draft without querying or requiring a route remount", () => {
  vi.stubGlobal("fetch", vi.fn());
  render(<UniversalSearch />);
  const input = screen.getByRole("combobox", {
    name: "Search records or use #tag",
  });
  fireEvent.change(input, { target: { value: "Draft" } });
  fireEvent.click(screen.getByRole("button", { name: "Clear search" }));
  expect(input).toHaveValue("");
  expect(fetch).not.toHaveBeenCalled();
});
it("guards pending saves and refreshes the selected record without refetching Search or the Library directory", async () => {
  state.parameters = "q=research";
  window.history.replaceState({}, "", "/search?q=research");
  const fetcher = previewFetch();
  render(<UniversalSearch />);
  fireEvent.click(
    await screen.findByRole("button", { name: "View Research result" }),
  );
  const modal = await screen.findByRole("dialog", { name: "Research result" });
  fireEvent.click(within(modal).getByRole("button", { name: "Edit record" }));
  fireEvent.change(screen.getByLabelText("Title (required)"), {
    target: { value: "Updated title" },
  });
  let release!: (result: ReturnType<typeof response>) => void;
  fetcher.mockImplementationOnce(
    () =>
      new Promise((resolve) => {
        release = resolve;
      }),
  );
  fireEvent.click(screen.getByRole("button", { name: "Save record" }));
  await waitFor(() => expect(release).toBeDefined());
  fireEvent.click(screen.getByRole("button", { name: "Close record dialog" }));
  expect(
    screen.getByText(/Please wait for the current save/),
  ).toBeInTheDocument();
  expect(
    fireEvent.click(
      screen.getByRole("link", { name: "Open in Record Library" }),
    ),
  ).toBe(false);
  await act(async () => release(response({ id: row.id })));
  await screen.findByRole("dialog", { name: "Research result" });
  fireEvent.click(screen.getByRole("button", { name: "Close" }));
  expect(
    screen.getByText(/Search again to refresh result summaries/),
  ).toBeInTheDocument();
  expect(
    fetcher.mock.calls.filter(([url]) => url.startsWith("/api/search?")),
  ).toHaveLength(1);
  expect(
    fetcher.mock.calls.some(([url]) =>
      url.startsWith("/api/academic-records?"),
    ),
  ).toBe(false);
});

it("keeps record-only coverage guidance associated with the prominent search field", () => {
  vi.stubGlobal("fetch", vi.fn());
  render(<UniversalSearch />);
  const input = screen.getByRole("combobox", {
    name: "Search records or use #tag",
  });
  expect(input).toHaveAccessibleDescription(/Academic records only/);
  expect(
    screen.getByRole("group", { name: "Search filters" }),
  ).toContainElement(screen.getByLabelText("Category"));
  expect(
    screen.getByText(
      /attachment names or contents are not currently searchable/,
    ),
  ).toBeVisible();
  expect(screen.getByText("Find an academic record")).toBeVisible();
  expect(screen.queryByRole("complementary")).not.toBeInTheDocument();
});

it("distinguishes completed no matches from an incomplete empty segment", async () => {
  state.parameters = "q=missing";
  vi.stubGlobal(
    "fetch",
    vi.fn().mockResolvedValue(response({ ...page, results: [], scanned: 12 })),
  );
  render(<UniversalSearch />);
  await screen.findByRole("heading", { name: "No matching records" });
  expect(screen.getByRole("status")).toHaveTextContent(
    "0 loaded results. Search complete for the selected filters.",
  );
  expect(
    screen.queryByRole("button", { name: "Continue search" }),
  ).not.toBeInTheDocument();
});

it("retains results through failed continuation, retries the same cursor and labels coverage honestly", async () => {
  state.parameters = "q=Research";
  let finish!: (value: unknown) => void;
  const fetcher = vi
    .fn()
    .mockResolvedValueOnce(response({ ...page, nextCursor: "next" }))
    .mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          finish = resolve;
        }),
    )
    .mockResolvedValueOnce(
      response({
        ...page,
        results: [{ ...row, id: "S".repeat(20), title: "Second result" }],
      }),
    );
  vi.stubGlobal("fetch", fetcher);
  render(<UniversalSearch />);
  await screen.findByRole("link", { name: row.title });
  fireEvent.click(screen.getByRole("button", { name: "Continue search" }));
  expect(screen.getByRole("status")).toHaveTextContent(
    "1 loaded result remains available",
  );
  expect(
    screen.getByRole("button", { name: "Continue search" }),
  ).toBeDisabled();
  expect(screen.getByRole("link", { name: row.title })).toBeVisible();
  await act(async () =>
    finish(response({ error: "Continuation unavailable" }, false)),
  );
  expect(screen.getByRole("alert")).toHaveTextContent(
    "Continuation unavailable",
  );
  expect(screen.getByRole("status")).toHaveTextContent(
    "1 loaded result retained. Search could not finish",
  );
  expect(
    screen.queryByText(/Search complete for the selected filters/),
  ).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Retry search" }));
  await screen.findByRole("link", { name: "Second result" });
  expect(fetcher.mock.calls.slice(1).map(([url]) => url)).toEqual(
    Array(2).fill("/api/search?q=Research&cursor=next"),
  );
  expect(screen.getAllByRole("link", { name: row.title })).toHaveLength(1);
  expect(screen.getByRole("status")).toHaveTextContent(
    "2 loaded results. Search complete",
  );
});
