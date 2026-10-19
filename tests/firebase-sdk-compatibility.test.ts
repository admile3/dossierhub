import { generateKeyPairSync } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { deleteApp, getApps } from "firebase-admin/app";
import { Firestore } from "firebase-admin/firestore";
vi.mock("server-only", () => ({}));
import {
  adminApp,
  adminServices,
  withMaintenanceCredentials,
} from "@/lib/firebase/admin";
import { attachmentBucket } from "@/lib/files/storage";

// Synthetic key generated in memory; constructors only, never tokens or Firebase requests.
const { privateKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
const pem = privateKey.export({ format: "pem", type: "pkcs8" }).toString();
beforeEach(() => {
  vi.stubEnv("NODE_ENV", "production");
  vi.stubEnv("FIREBASE_ADMIN_PROJECT_ID", "dossierhub-6a2e3");
  vi.stubEnv(
    "FIREBASE_ADMIN_STORAGE_BUCKET",
    "dossierhub-6a2e3.firebasestorage.app",
  );
  vi.stubEnv("FIREBASE_ADMIN_CLIENT_EMAIL", "test@example.invalid");
  vi.stubEnv("FIREBASE_ADMIN_PRIVATE_KEY", pem);
  for (const name of [
    "FIREBASE_AUTH_EMULATOR_HOST",
    "FIRESTORE_EMULATOR_HOST",
    "STORAGE_EMULATOR_HOST",
    "FIREBASE_STORAGE_EMULATOR_HOST",
  ])
    vi.stubEnv(name, "");
});
afterEach(async () => {
  await Promise.all(
    getApps()
      .filter((app) =>
        ["dossierhub-admin", "dossierhub-maintenance"].includes(app.name),
      )
      .map(deleteApp),
  );
  vi.unstubAllEnvs();
});

describe("real Firebase Admin SDK constructor compatibility without network access", () => {
  it("initializes and reuses the certificate app with Auth, Firestore and private bucket selection", () => {
    const app = adminApp();
    const services = adminServices();
    expect(adminApp()).toBe(app);
    expect(app.name).toBe("dossierhub-admin");
    expect(services.auth.app).toBe(app);
    expect(app.options.projectId).toBe("dossierhub-6a2e3");
    expect(services.db).toBeInstanceOf(Firestore);
    expect(attachmentBucket().name).toBe(
      "dossierhub-6a2e3.firebasestorage.app",
    );
  });
  it("initializes a separate ADC worker app without granting the web context an ADC fallback", async () => {
    vi.stubEnv("FIREBASE_ADMIN_CLIENT_EMAIL", "");
    vi.stubEnv("FIREBASE_ADMIN_PRIVATE_KEY", "");
    await withMaintenanceCredentials(async () => {
      await Promise.resolve();
      expect(adminApp().name).toBe("dossierhub-maintenance");
      expect(adminApp().options.projectId).toBe("dossierhub-6a2e3");
      expect(adminServices().db).toBeInstanceOf(Firestore);
      expect(attachmentBucket().name).toBe(
        "dossierhub-6a2e3.firebasestorage.app",
      );
    });
    expect(adminApp).toThrow("incomplete");
  });
});
