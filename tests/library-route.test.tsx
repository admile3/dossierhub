import { beforeEach, describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
const mocks = vi.hoisted(() => ({ guard: vi.fn(), list: vi.fn() }));
vi.mock("@/lib/auth/session", () => ({ requireSession: mocks.guard }));
vi.mock("@/lib/data/academic-records", () => ({
  listAcademicRecords: mocks.list,
}));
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
    const records = await boundary.props.children.type();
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
    await expect(boundary.props.children.type()).rejects.toThrow(
      "Firestore unavailable",
    );
  });
});
