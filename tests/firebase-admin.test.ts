import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
const mocks = vi.hoisted(() => ({ cert: vi.fn(), initialize: vi.fn() }));
vi.mock("firebase-admin/app", () => ({
  cert: mocks.cert,
  getApps: () => [],
  initializeApp: mocks.initialize,
}));
vi.mock("firebase-admin/auth", () => ({ getAuth: vi.fn() }));
vi.mock("firebase-admin/firestore", () => ({ getFirestore: vi.fn() }));
import { adminServices } from "@/lib/firebase/admin";
describe("explicit production Admin configuration", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("FIREBASE_ADMIN_PROJECT_ID", "dossierhub-6a2e3");
    vi.stubEnv("FIREBASE_ADMIN_CLIENT_EMAIL", "test@example.invalid");
    vi.stubEnv("FIREBASE_ADMIN_PRIVATE_KEY", "synthetic-test-key");
    vi.stubEnv("FIREBASE_AUTH_EMULATOR_HOST", "");
    vi.stubEnv("FIRESTORE_EMULATOR_HOST", "");
  });
  afterEach(() => vi.unstubAllEnvs());
  it("never silently uses application-default credentials", () => {
    vi.stubEnv("FIREBASE_ADMIN_PRIVATE_KEY", "");
    expect(adminServices).toThrow("incomplete");
    expect(mocks.initialize).not.toHaveBeenCalled();
  });
  it.each(["FIREBASE_AUTH_EMULATOR_HOST", "FIRESTORE_EMULATOR_HOST"])(
    "rejects emulator override %s in production",
    (name) => {
      vi.stubEnv(name, "localhost:8080");
      expect(adminServices).toThrow("invalid");
    },
  );
  it("rejects another production project", () => {
    vi.stubEnv("FIREBASE_ADMIN_PROJECT_ID", "another-project");
    expect(adminServices).toThrow("invalid");
  });
  it("initializes only the explicit DossierHub project with private server credentials", () => {
    adminServices();
    expect(mocks.initialize).toHaveBeenCalledWith(
      expect.objectContaining({ projectId: "dossierhub-6a2e3" }),
      "dossierhub-admin",
    );
  });
});
