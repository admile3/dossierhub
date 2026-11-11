import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
vi.mock("server-only", () => ({}));
const mocks = vi.hoisted(() => ({
  cookie: vi.fn(),
  verify: vi.fn(),
  profile: vi.fn(),
}));
vi.mock("next/headers", () => ({
  cookies: async () => ({ get: mocks.cookie }),
}));
vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new Error(`REDIRECT:${url}`);
  },
}));
vi.mock("@/lib/firebase/admin", () => ({
  adminServices: () => ({ auth: { verifySessionCookie: mocks.verify } }),
}));
vi.mock("@/lib/data/user-profile", () => ({
  ownProfile: mocks.profile,
  AccountUnavailableError: class extends Error {},
}));
vi.mock("@/features/auth/sign-out", () => ({
  SignOut: () => <button>Sign out</button>,
}));
vi.mock("@/features/dashboard/recent-summary", () => ({
  DashboardRecentSummary: () => <span>Recent summary</span>,
}));
vi.mock("@/features/dashboard/record-summary", () => ({
  DashboardRecordSummary: () => <span>Record summary</span>,
}));
vi.mock("@/features/dashboard/track-summary", () => ({
  DashboardTrackSummary: () => <span>Track summary</span>,
}));
import Dashboard from "@/app/(workspace)/dashboard/page";
import Login from "@/app/login/page";
import { AccountUnavailableError } from "@/lib/data/user-profile";
const identity = {
  uid: "owner",
  email_verified: true,
  firebase: { sign_in_provider: "google.com" },
};
describe("protected route boundary", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mocks.verify.mockResolvedValue(identity);
    mocks.profile.mockResolvedValue({ displayName: "Scholar" });
  });
  it("redirects anonymous dashboard requests before reading any private data", async () => {
    await expect(Dashboard()).rejects.toThrow("REDIRECT:/login");
    expect(mocks.profile).not.toHaveBeenCalled();
  });
  it("renders only the verified owner's welcome view", async () => {
    mocks.cookie.mockReturnValue({ value: "valid-session" });
    const html = renderToStaticMarkup(await Dashboard());
    expect(html).toContain("Welcome, Scholar");
    expect(mocks.profile).toHaveBeenCalledWith(identity);
  });
  it("redirects a valid session past the login prompt", async () => {
    mocks.cookie.mockReturnValue({ value: "valid-session" });
    await expect(Login()).rejects.toThrow("REDIRECT:/dashboard");
  });
  it("does not display a suspended account's profile", async () => {
    mocks.cookie.mockReturnValue({ value: "valid-session" });
    mocks.profile.mockRejectedValue(new AccountUnavailableError());
    const html = renderToStaticMarkup(await Dashboard());
    expect(html).toContain("Account unavailable");
    expect(html).not.toContain("Scholar");
  });
  it("does not mask Firestore outages as authenticated content", async () => {
    mocks.cookie.mockReturnValue({ value: "valid-session" });
    mocks.profile.mockRejectedValue(new Error("Firestore unavailable"));
    await expect(Dashboard()).rejects.toThrow("Firestore unavailable");
  });
});
