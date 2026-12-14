import { beforeEach, expect, it, vi } from "vitest";
const auth = vi.hoisted(() => ({ session: vi.fn(), profile: vi.fn() }));
vi.mock("@/lib/auth/session", () => ({ requireSession: auth.session }));
vi.mock("@/lib/data/user-profile", () => ({ ownProfile: auth.profile }));
vi.mock("@/features/calendar/calendar", () => ({ Calendar: () => null }));
import CalendarPage from "@/app/(workspace)/calendar/page";
beforeEach(() => vi.resetAllMocks());
it("requires a verified session before accessing a private calendar", async () => {
  auth.session.mockRejectedValue(new Error("REDIRECT:/login"));
  await expect(CalendarPage()).rejects.toThrow("REDIRECT:/login");
  expect(auth.profile).not.toHaveBeenCalled();
});
it("checks the active profile belonging to the verified session", async () => {
  const identity = { uid: "owner" };
  auth.session.mockResolvedValue(identity);
  auth.profile.mockResolvedValue({ uid: "owner", status: "active" });
  expect(await CalendarPage()).toBeDefined();
  expect(auth.profile).toHaveBeenCalledWith(identity);
});
it("does not render an unavailable account's calendar", async () => {
  auth.session.mockResolvedValue({ uid: "owner" });
  auth.profile.mockRejectedValue(new Error("Account unavailable"));
  await expect(CalendarPage()).rejects.toThrow("Account unavailable");
});
