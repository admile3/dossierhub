import { beforeEach, describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
const mocks = vi.hoisted(() => ({
  guard: vi.fn(),
  list: vi.fn(),
  resolve: vi.fn(),
}));
vi.mock("@/lib/auth/session", () => ({ requireSession: mocks.guard }));
vi.mock("@/lib/data/academic-records", () => ({
  listAcademicRecords: mocks.list,
}));
vi.mock("@/lib/data/references", () => ({
  resolveLibraryReference: mocks.resolve,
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

describe("Library deep-link initialization", () => {
  beforeEach(() => vi.resetAllMocks());
  it.each([false, true])(
    "opens a targeted record/document after independent page requests, attachment=%s",
    async (document) => {
      mocks.guard.mockResolvedValue({ uid: "owner" });
      mocks.list.mockResolvedValue({ records: [], nextCursor: null });
      const id = "A".repeat(20),
        attachmentId = "b".repeat(32);
      const ref = document
        ? { type: "supportingDocument", recordId: id, id: attachmentId }
        : { type: "academicRecord", id };
      const target = {
        resolution: {
          availability: "available",
          ref,
          type: ref.type,
          title: "Archived target",
          status: "archived",
          href: "/library",
        },
        record: { id, title: "Archived target", status: "archived" },
        attachment: null,
      };
      mocks.resolve.mockResolvedValue(target);
      for (let refresh = 0; refresh < 2; refresh++) {
        const page = await LibraryPage({
          searchParams: Promise.resolve({
            record: id,
            ...(document ? { attachment: attachmentId } : {}),
            action: "create",
            uid: "victim",
          }),
        });
        const child = page.props.children[1].props.children;
        const result = await child.type(child.props);
        expect(result.props.initialTarget).toEqual(target);
        expect(result.props.initialCreate).toBe(false);
      }
      expect(mocks.resolve).toHaveBeenCalledTimes(2);
      expect(mocks.resolve).toHaveBeenLastCalledWith(ref);
      expect(mocks.list).toHaveBeenLastCalledWith({ status: "archived" });
    },
  );
  it.each([
    { record: "bad" },
    { attachment: "b".repeat(32) },
    { record: ["A".repeat(20), "B".repeat(20)] },
    { record: "A".repeat(20), attachment: "bad" },
  ])(
    "does not open a different item for an invalid target %j",
    async (params) => {
      mocks.guard.mockResolvedValue({ uid: "owner" });
      mocks.list.mockResolvedValue({ records: [], nextCursor: null });
      const page = await LibraryPage({ searchParams: Promise.resolve(params) });
      const child = page.props.children[1].props.children;
      const result = await child.type(child.props);
      expect(result.props.invalidTarget).toBe(true);
      expect(result.props.initialTarget).toBeNull();
      expect(mocks.resolve).not.toHaveBeenCalled();
    },
  );
});
