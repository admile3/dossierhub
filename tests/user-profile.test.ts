import { beforeEach, describe, expect, it, vi } from "vitest";
import type { DecodedIdToken, UserRecord } from "firebase-admin/auth";
vi.mock("server-only", () => ({}));
const mocks = vi.hoisted(() => ({
  doc: vi.fn(),
  get: vi.fn(),
  update: vi.fn(),
  create: vi.fn(),
  read: vi.fn(),
}));
vi.mock("@/lib/firebase/admin", () => ({
  adminServices: () => ({
    db: {
      doc: mocks.doc,
      runTransaction: (fn: (transaction: unknown) => Promise<void>) =>
        fn({ get: mocks.get, update: mocks.update, create: mocks.create }),
    },
  }),
}));
import {
  saveGettingStarted,
  syncOwnProfile,
  ownProfile,
} from "@/lib/data/user-profile";
const identity = { uid: "owner" } as DecodedIdToken;
const user = {
  uid: "owner",
  displayName: "Scholar",
  email: "scholar@example.com",
  disabled: false,
} as UserRecord;
describe("server-only profile authorization", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mocks.doc.mockReturnValue({ get: mocks.read });
    mocks.get.mockResolvedValue({ exists: false });
  });
  it("creates a first-time profile at the verified user's path", async () => {
    await syncOwnProfile(identity, user);
    expect(mocks.doc).toHaveBeenCalledWith("users/owner");
    expect(mocks.create).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        uid: "owner",
        displayName: "Scholar",
        accountStatus: "active",
        gettingStarted: "welcome",
        createdAt: expect.anything(),
        updatedAt: expect.anything(),
      }),
    );
  });
  it("updates only identity metadata; preserves createdAt, status, and user-managed fields", async () => {
    mocks.get.mockResolvedValue({
      exists: true,
      data: () => ({
        accountStatus: "active",
        createdAt: "original",
        preferences: { theme: "light" },
      }),
    });
    await syncOwnProfile(identity, user);
    expect(mocks.create).not.toHaveBeenCalled();
    const metadata = mocks.update.mock.calls[0][1];
    expect(Object.keys(metadata).sort()).toEqual(
      ["uid", "displayName", "email", "photoURL", "updatedAt"].sort(),
    );
    // Repeated sign-ins still update, never recreate or reset managed data.
    await syncOwnProfile(identity, user);
    expect(mocks.update).toHaveBeenCalledTimes(2);
  });
  it("rejects mismatched identity and disabled Auth accounts before accessing Firestore", async () => {
    await expect(
      syncOwnProfile(identity, { ...user, uid: "victim" } as UserRecord),
    ).rejects.toThrow();
    await expect(
      syncOwnProfile(identity, { ...user, disabled: true } as UserRecord),
    ).rejects.toThrow();
    expect(mocks.doc).not.toHaveBeenCalled();
  });
  it("cannot reactivate a suspended profile", async () => {
    mocks.get.mockResolvedValue({
      exists: true,
      data: () => ({ accountStatus: "suspended" }),
    });
    await expect(syncOwnProfile(identity, user)).rejects.toThrow();
    expect(mocks.update).not.toHaveBeenCalled();
  });
  it("reads only the session owner's active profile", async () => {
    mocks.read.mockResolvedValue({
      exists: true,
      data: () => ({ accountStatus: "active", displayName: "Scholar" }),
    });
    expect(await ownProfile(identity)).toEqual({ displayName: "Scholar" });
    expect(mocks.doc).toHaveBeenCalledWith("users/owner");
  });
  it("rejects missing and inactive profiles", async () => {
    mocks.read.mockResolvedValue({ exists: false });
    await expect(ownProfile(identity)).rejects.toThrow();
    mocks.read.mockResolvedValue({
      exists: true,
      data: () => ({ accountStatus: "suspended" }),
    });
    await expect(ownProfile(identity)).rejects.toThrow();
  });
  it("rejects malformed document identifiers before reading or writing", async () => {
    const invalid = { uid: "owner/other" } as DecodedIdToken;
    await expect(ownProfile(invalid)).rejects.toThrow();
    await expect(
      syncOwnProfile(invalid, { ...user, uid: invalid.uid } as UserRecord),
    ).rejects.toThrow();
    expect(mocks.doc).not.toHaveBeenCalled();
  });
});
it("stores guide progress only on the verified active account", async () => {
  mocks.get.mockResolvedValue({
    exists: true,
    data: () => ({ accountStatus: "active" }),
  });
  mocks.update.mockClear();
  await saveGettingStarted(identity, ["record"]);
  expect(mocks.doc).toHaveBeenCalledWith("users/owner");
  expect(mocks.update).toHaveBeenCalledWith(expect.anything(), {
    gettingStarted: ["record"],
  });
  mocks.get.mockResolvedValue({
    exists: true,
    data: () => ({ accountStatus: "disabled" }),
  });
  await expect(saveGettingStarted(identity, "done")).rejects.toThrow();
  await expect(
    saveGettingStarted(identity, { uid: "other" }),
  ).rejects.toThrow();
  expect(mocks.update).toHaveBeenCalledTimes(1);
});
