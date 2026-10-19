import { beforeEach, afterEach, describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
const mocks = vi.hoisted(() => ({
  verifyIdToken: vi.fn(),
  getUser: vi.fn(),
  createSessionCookie: vi.fn(),
  sync: vi.fn(),
}));
vi.mock("@/lib/firebase/admin", () => ({
  adminServices: () => ({ auth: mocks }),
}));
vi.mock("@/lib/data/user-profile", () => ({
  syncOwnProfile: mocks.sync,
  AccountUnavailableError: class extends Error {},
}));
import { POST, DELETE } from "@/app/api/auth/session/route";
import { AccountUnavailableError } from "@/lib/data/user-profile";
import { isSameOrigin } from "@/lib/auth/origin";
const origin = "http://localhost:3000";
function request(
  body: unknown = { idToken: "google-token" },
  headers: Record<string, string> = {},
) {
  return new Request(`${origin}/api/auth/session`, {
    method: "POST",
    headers: { origin, "content-type": "application/json", ...headers },
    body: JSON.stringify(body),
  });
}
const identity = () => ({
  uid: "verified-owner",
  auth_time: Math.floor(Date.now() / 1000),
  email_verified: true,
  firebase: { sign_in_provider: "google.com" },
});
describe("session exchange and CSRF protection", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.stubEnv("AUTH_ORIGIN", origin);
    mocks.verifyIdToken.mockResolvedValue(identity());
    mocks.getUser.mockResolvedValue({
      uid: "verified-owner",
      emailVerified: true,
      providerData: [{ providerId: "google.com" }],
    });
    mocks.createSessionCookie.mockResolvedValue("signed-cookie");
  });
  afterEach(() => vi.unstubAllEnvs());
  it("verifies token and creates profile before setting a secure server session", async () => {
    const response = await POST(request());
    expect(response.status).toBe(200);
    expect(mocks.verifyIdToken).toHaveBeenCalledWith("google-token", true);
    expect(mocks.getUser).toHaveBeenCalledWith("verified-owner");
    expect(mocks.sync).toHaveBeenCalledWith(
      expect.objectContaining({ uid: "verified-owner" }),
      expect.objectContaining({ uid: "verified-owner" }),
    );
    expect(mocks.createSessionCookie).toHaveBeenCalledWith("google-token", {
      expiresIn: 432000000,
    });
    const cookie = response.headers.get("set-cookie");
    expect(cookie).toContain("HttpOnly");
    expect(cookie).toContain("SameSite=lax");
    expect(response.headers.get("cache-control")).toBe("no-store");
  });
  it.each([
    "auth/invalid-id-token",
    "auth/id-token-expired",
    "auth/id-token-revoked",
    "auth/user-disabled",
  ])("rejects forged/expired credentials: %s", async (code) => {
    mocks.verifyIdToken.mockRejectedValue({ code });
    const response = await POST(request());
    expect(response.status).toBe(401);
    expect(response.headers.get("set-cookie")).toBeNull();
    expect(mocks.sync).not.toHaveBeenCalled();
  });
  it("rejects old authentication even when the ID token remains valid", async () => {
    mocks.verifyIdToken.mockResolvedValue({ ...identity(), auth_time: 1 });
    expect((await POST(request())).status).toBe(401);
  });
  it.each([
    { email_verified: false },
    { firebase: { sign_in_provider: "password" } },
    { auth_time: NaN },
    { auth_time: Math.floor(Date.now() / 1000) + 3600 },
  ])(
    "rejects unverified, non-Google, or invalid auth time",
    async (overrides) => {
      mocks.verifyIdToken.mockResolvedValue({ ...identity(), ...overrides });
      expect((await POST(request())).status).toBe(401);
    },
  );
  it("rejects an unverified current Auth user", async () => {
    mocks.getUser.mockResolvedValue({ emailVerified: false });
    expect((await POST(request())).status).toBe(401);
  });
  it("does not issue a cookie when a profile is disabled", async () => {
    mocks.sync.mockRejectedValue(new AccountUnavailableError());
    expect((await POST(request())).status).toBe(403);
    expect(mocks.createSessionCookie).not.toHaveBeenCalled();
  });
  it("does not leak infrastructure errors or establish a session on failure", async () => {
    mocks.sync.mockRejectedValue(new Error("PRIVATE credential details"));
    const response = await POST(request());
    expect(response.status).toBe(503);
    expect(await response.text()).not.toContain("PRIVATE");
    expect(response.headers.get("set-cookie")).toBeNull();
  });
  it.each([{ uid: "victim", idToken: "token" }, {}, { idToken: 12 }])(
    "rejects malformed bodies and client-selected identities",
    async (body) => {
      expect((await POST(request(body))).status).toBe(400);
      expect(mocks.verifyIdToken).not.toHaveBeenCalled();
    },
  );
  it("bounds requests and rejects invalid JSON/content types", async () => {
    expect((await POST(request({ idToken: "x".repeat(19000) }))).status).toBe(
      413,
    );
    expect(
      (await POST(request({}, { "content-type": "text/plain" }))).status,
    ).toBe(415);
    expect(
      (
        await POST(
          new Request(`${origin}/api/auth/session`, {
            method: "POST",
            headers: { origin, "content-type": "application/json" },
            body: "{",
          }),
        )
      ).status,
    ).toBe(400);
  });
  it.each<Record<string, string>>([
    { origin: "https://evil.example" },
    { origin: "" },
    { "sec-fetch-site": "cross-site" },
    { "sec-fetch-site": "same-site" },
  ])("blocks CSRF for login and logout", async (headers) => {
    expect((await POST(request({}, headers))).status).toBe(403);
    expect((await DELETE(request({}, headers))).status).toBe(403);
    expect(mocks.verifyIdToken).not.toHaveBeenCalled();
  });
  it("clears expired or valid sessions on device-local sign-out", async () => {
    const response = await DELETE(request());
    expect(response.status).toBe(200);
    expect(response.headers.get("set-cookie")).toContain("Max-Age=0");
    expect(mocks.verifyIdToken).not.toHaveBeenCalled();
  });
  it("requires explicitly configured HTTPS origins in production", () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("AUTH_ORIGIN", "");
    expect(isSameOrigin(request())).toBe(false);
    vi.stubEnv("AUTH_ORIGIN", origin);
    expect(isSameOrigin(request())).toBe(false);
    vi.stubEnv("AUTH_ORIGIN", "https://dossierhub.vercel.app");
    expect(
      isSameOrigin(
        new Request("http://internal/api", {
          headers: { origin: "https://dossierhub.vercel.app" },
        }),
      ),
    ).toBe(true);
  });
});
