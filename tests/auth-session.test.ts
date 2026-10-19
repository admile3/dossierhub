import { beforeEach, describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
const mocks = vi.hoisted(() => ({ verify: vi.fn(), cookie: vi.fn() }));
vi.mock("@/lib/firebase/admin", () => ({
  adminServices: () => ({ auth: { verifySessionCookie: mocks.verify } }),
}));
vi.mock("next/headers", () => ({
  cookies: async () => ({ get: mocks.cookie }),
}));
vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new Error(`REDIRECT:${url}`);
  },
}));
import {
  currentSession,
  requireSession,
  sessionCookieOptions,
} from "@/lib/auth/session";

describe("server session guard", () => {
  beforeEach(() => vi.resetAllMocks());
  it("redirects unauthenticated users without contacting Firebase", async () => {
    await expect(requireSession()).rejects.toThrow("REDIRECT:/login");
    expect(mocks.verify).not.toHaveBeenCalled();
  });
  it("accepts only a server-verified session and checks revocation", async () => {
    mocks.cookie.mockReturnValue({ value: "signed-session" });
    mocks.verify.mockResolvedValue({
      uid: "owner",
      email_verified: true,
      firebase: { sign_in_provider: "google.com" },
    });
    expect(await requireSession()).toMatchObject({ uid: "owner" });
    expect(mocks.verify).toHaveBeenCalledWith("signed-session", true);
  });
  it.each([
    "auth/invalid-session-cookie",
    "auth/session-cookie-expired",
    "auth/session-cookie-revoked",
    "auth/user-disabled",
    "auth/user-not-found",
  ])("rejects %s", async (code) => {
    mocks.cookie.mockReturnValue({ value: "bad" });
    mocks.verify.mockRejectedValue({ code });
    expect(await currentSession()).toBeNull();
  });
  it("fails closed on operational failures", async () => {
    mocks.cookie.mockReturnValue({ value: "cookie" });
    mocks.verify.mockRejectedValue(new Error("credentials unavailable"));
    await expect(requireSession()).rejects.toThrow("credentials unavailable");
  });
  it("uses HttpOnly SameSite cookies with bounded lifetime", () => {
    expect(sessionCookieOptions).toMatchObject({
      httpOnly: true,
      sameSite: "lax",
      path: "/",
      maxAge: 432000,
    });
  });
  it("rejects a session for a non-Google or unverified identity", async () => {
    mocks.cookie.mockReturnValue({ value: "cookie" });
    mocks.verify.mockResolvedValue({
      uid: "owner",
      email_verified: false,
      firebase: { sign_in_provider: "google.com" },
    });
    expect(await currentSession()).toBeNull();
    mocks.verify.mockResolvedValue({
      uid: "owner",
      email_verified: true,
      firebase: { sign_in_provider: "password" },
    });
    expect(await currentSession()).toBeNull();
  });
  it("sets production Secure and __Host cookie protections", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.resetModules();
    try {
      const production = await import("@/lib/auth/session");
      expect(production.sessionCookieName).toBe("__Host-dossierhub-session");
      expect(production.sessionCookieOptions.secure).toBe(true);
      expect(production.sessionCookieOptions).not.toHaveProperty("domain");
    } finally {
      vi.unstubAllEnvs();
    }
  });
});
