import { beforeEach, afterEach, describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
const mocks = vi.hoisted(() => ({ bucket: vi.fn(), metadata: vi.fn() }));
vi.mock("@/lib/firebase/admin", () => ({ adminApp: () => ({}) }));
vi.mock("firebase-admin/storage", () => ({
  getStorage: () => ({ bucket: mocks.bucket }),
}));
import { attachmentBucket, privateAttachmentBucket } from "@/lib/files/storage";
beforeEach(() => {
  vi.resetAllMocks();
  vi.stubEnv("NODE_ENV", "production");
  vi.stubEnv(
    "FIREBASE_ADMIN_STORAGE_BUCKET",
    "dossierhub-6a2e3.firebasestorage.app",
  );
  vi.stubEnv("STORAGE_EMULATOR_HOST", "");
  vi.stubEnv("FIREBASE_STORAGE_EMULATOR_HOST", "");
  mocks.bucket.mockReturnValue({ getMetadata: mocks.metadata });
});
afterEach(() => vi.unstubAllEnvs());
describe("private storage configuration", () => {
  it("requires explicit project-specific production bucket configuration", () => {
    vi.stubEnv("FIREBASE_ADMIN_STORAGE_BUCKET", "");
    expect(attachmentBucket).toThrow();
    vi.stubEnv("FIREBASE_ADMIN_STORAGE_BUCKET", "other.appspot.com");
    expect(attachmentBucket).toThrow();
    expect(mocks.bucket).not.toHaveBeenCalled();
  });
  it.each(["STORAGE_EMULATOR_HOST", "FIREBASE_STORAGE_EMULATOR_HOST"])(
    "rejects production emulator %s",
    (name) => {
      vi.stubEnv(name, "localhost:9199");
      expect(attachmentBucket).toThrow();
    },
  );
  it.each([
    {
      publicAccessPrevention: "inherited",
      uniformBucketLevelAccess: { enabled: true },
    },
    {
      publicAccessPrevention: "enforced",
      uniformBucketLevelAccess: { enabled: false },
    },
  ])(
    "fails closed on unverified privacy settings",
    async (iamConfiguration) => {
      mocks.metadata.mockResolvedValue([{ iamConfiguration }]);
      await expect(privateAttachmentBucket()).rejects.toThrow(
        "public-access prevention",
      );
    },
  );
  it("accepts an explicitly private bucket with uniform access", async () => {
    mocks.metadata.mockResolvedValue([
      {
        iamConfiguration: {
          publicAccessPrevention: "enforced",
          uniformBucketLevelAccess: { enabled: true },
        },
      },
    ]);
    await expect(privateAttachmentBucket()).resolves.toBeTruthy();
  });
});
