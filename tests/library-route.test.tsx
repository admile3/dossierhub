import { describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
const mocks = vi.hoisted(() => ({ guard: vi.fn(), list: vi.fn() }));
vi.mock("@/lib/auth/session", () => ({ requireSession: mocks.guard }));
vi.mock("@/lib/data/academic-records", () => ({
  listAcademicRecords: mocks.list,
}));
import LibraryPage from "@/app/library/page";
describe("library page guard", () => {
  it("does not retrieve records when authentication redirects", async () => {
    mocks.guard.mockRejectedValue(new Error("REDIRECT:/login"));
    await expect(LibraryPage()).rejects.toThrow("REDIRECT:/login");
    expect(mocks.list).not.toHaveBeenCalled();
  });
  it("loads only the default active bounded page after server authorization", async () => {
    mocks.guard.mockResolvedValue({ uid: "owner" });
    mocks.list.mockResolvedValue({ records: [], nextCursor: null });
    await LibraryPage();
    expect(mocks.list).toHaveBeenCalledWith({ status: "active" });
  });
});
