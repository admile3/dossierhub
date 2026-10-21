// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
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
      screen.getByRole("heading", { name: "Your work, easier to find" }),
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
  expect(
    screen.getByText(/not ranked across your entire account/),
  ).toBeInTheDocument();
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
