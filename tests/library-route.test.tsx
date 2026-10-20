import { beforeEach, describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
const mocks = vi.hoisted(() => ({ guard: vi.fn(), list: vi.fn() }));
vi.mock("@/lib/auth/session", () => ({ requireSession: mocks.guard }));
vi.mock("@/lib/data/academic-records", () => ({
  listAcademicRecords: mocks.list,
}));
import { recordCategories } from "@/schemas/record";
import LibraryPage from "@/app/(workspace)/library/page";
describe("library page guard", () => {
  beforeEach(() => vi.resetAllMocks());
  it("does not retrieve records when authentication redirects", async () => {
    mocks.guard.mockRejectedValue(new Error("REDIRECT:/login"));
    await expect(LibraryPage()).rejects.toThrow("REDIRECT:/login");
    expect(mocks.list).not.toHaveBeenCalled();
  });
  it("loads only the default active bounded page after server authorization", async () => {
    mocks.guard.mockResolvedValue({ uid: "owner" });
    mocks.list.mockResolvedValue({ records: [], nextCursor: null });
    const page = await LibraryPage();
    expect(mocks.list).not.toHaveBeenCalled();
    const boundary = page.props.children[1];
    expect(boundary.props.fallback.type.name).toBe("LibraryLoading");
    const records = await boundary.props.children.type(
      boundary.props.children.props,
    );
    expect(records.props.initialPage).toEqual({
      records: [],
      nextCursor: null,
    });
    expect(mocks.list).toHaveBeenCalledExactlyOnceWith({ status: "active" });
  });
  it("propagates record-read failures to the workspace error boundary", async () => {
    mocks.guard.mockResolvedValue({ uid: "owner" });
    mocks.list.mockRejectedValue(new Error("Firestore unavailable"));
    const page = await LibraryPage();
    const boundary = page.props.children[1];
    await expect(
      boundary.props.children.type(boundary.props.children.props),
    ).rejects.toThrow("Firestore unavailable");
  });
  it.each(Object.keys(recordCategories))(
    "applies the %s category before pagination",
    async (category) => {
      mocks.guard.mockResolvedValue({ uid: "owner" });
      mocks.list.mockResolvedValue({ records: [], nextCursor: null });
      const page = await LibraryPage({
        searchParams: Promise.resolve({ category }),
      });
      const child = page.props.children[1].props.children;
      const records = await child.type(child.props);
      expect(mocks.list).toHaveBeenCalledExactlyOnceWith({
        status: "active",
        category,
      });
      expect(records.props.initialCategory).toBe(category);
      expect(records.props.initialCreate).toBe(false);
    },
  );
  it("opens only the existing editor for a validated create intent", async () => {
    mocks.guard.mockResolvedValue({ uid: "owner" });
    mocks.list.mockResolvedValue({ records: [], nextCursor: null });
    const page = await LibraryPage({
      searchParams: Promise.resolve({ action: "create" }),
    });
    const child = page.props.children[1].props.children;
    const records = await child.type(child.props);
    expect(records.props.initialCreate).toBe(true);
    expect(mocks.list).toHaveBeenCalledExactlyOnceWith({ status: "active" });
  });
  it("ignores malformed navigation and never passes caller identity or extra fields to data access", async () => {
    mocks.guard.mockResolvedValue({ uid: "owner" });
    mocks.list.mockResolvedValue({ records: [], nextCursor: null });
    const page = await LibraryPage({
      searchParams: Promise.resolve({
        category: ["teaching", "research"],
        action: ["create"],
        uid: "another-user",
      }),
    });
    const child = page.props.children[1].props.children;
    const records = await child.type(child.props);
    expect(records.props.initialCreate).toBe(false);
    expect(records.props.initialCategory).toBe("");
    expect(mocks.list).toHaveBeenCalledExactlyOnceWith({ status: "active" });
  });
});
