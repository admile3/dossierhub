import { describe, expect, it, vi } from "vitest";
import net from "node:net";
import { createServer } from "node:http";
import { installEmulatorSocketFence } from "../integration/reconciliation/network";
import {
  assertEmulatorEnvironment,
  assertEmulatorSocket,
  emulatorEnvironment,
} from "../integration/reconciliation/isolation";
describe("fail-closed emulator target policy", () => {
  const safe = emulatorEnvironment({});
  it("accepts only the explicit credential-free demo target", () =>
    expect(() => assertEmulatorEnvironment(safe)).not.toThrow());
  it.each([
    ["FIREBASE_ADMIN_PROJECT_ID", "dossierhub-6a2e3"],
    ["FIREBASE_ADMIN_STORAGE_BUCKET", "dossierhub-6a2e3.firebasestorage.app"],
    ["FIRESTORE_EMULATOR_HOST", "firestore.googleapis.com:443"],
    ["FIREBASE_STORAGE_EMULATOR_HOST", "storage.googleapis.com:443"],
    ["STORAGE_EMULATOR_HOST", "http://127.0.0.1:9199"],
    ["FIRESTORE_EMULATOR_HOST", "localhost:18080"],
    ["FIRESTORE_EMULATOR_HOST", ""],
    ["GOOGLE_APPLICATION_CREDENTIALS", "/tmp/credentials.json"],
    ["FIREBASE_ADMIN_PRIVATE_KEY", "not-a-real-key"],
    ["FIREBASE_TOKEN", "not-a-real-token"],
    ["NODE_ENV", "production"],
    ["NODE_ENV", ""],
    [
      "FIREBASE_CONFIG",
      '{"projectId":"demo-dossierhub-reconciliation","storageBucket":"dossierhub-6a2e3.appspot.com"}',
    ],
    [
      "FIREBASE_CONFIG",
      '{"projectId":"demo-dossierhub-reconciliation","databaseURL":"https://dossierhub-6a2e3.firebaseio.com"}',
    ],
    ["FIREBASE_CONFIG", '{"projectId":"dossierhub-6a2e3"}'],
  ])("rejects unsafe/missing configuration %s", (key, value) =>
    expect(() =>
      assertEmulatorEnvironment({ ...safe, [key]: value }),
    ).toThrow(),
  );
  it("rejects unsafe inherited targets before starting emulators", () =>
    expect(() =>
      emulatorEnvironment({ FIREBASE_ADMIN_PROJECT_ID: "dossierhub-6a2e3" }),
    ).toThrow());
  it.each([
    { host: "firestore.googleapis.com", port: 443 },
    { host: "169.254.169.254", port: 80 },
    { host: "127.0.0.1", port: 443 },
    { host: "localhost", port: 18080 },
    { path: "/tmp/socket" },
  ])("blocks non-emulator transport %j", (options) =>
    expect(() => assertEmulatorSocket(options)).toThrow(),
  );
  it("permits only the two fixed loopback emulator sockets", () => {
    for (const port of [18080, 19199])
      expect(() =>
        assertEmulatorSocket({ host: "127.0.0.1", port }),
      ).not.toThrow();
  });
});

describe("actual test transport fence", () => {
  it.each([
    "firestore.googleapis.com",
    "storage.googleapis.com",
    "169.254.169.254",
  ])("rejects %s before connection or credential discovery", (host) => {
    const restore = installEmulatorSocketFence();
    const socket = new net.Socket();
    try {
      vi.restoreAllMocks();
      expect(() => socket.connect(443, host)).toThrow("blocked non-emulator");
      expect(socket.connecting).toBe(false);
    } finally {
      socket.destroy();
      restore();
    }
  });
});

describe("Node normalized connection argument regression", () => {
  it("allows fetch's normalized-array connection to the fixed Firestore loopback endpoint", async () => {
    const requests: { method?: string; url?: string }[] = [];
    const server = createServer((request, response) => {
      requests.push({ method: request.method, url: request.url });
      response.setHeader("Connection", "close");
      response.end("local test server");
    });
    await new Promise<void>((resolve, reject) => {
      server.once("error", reject);
      server.listen(18080, "127.0.0.1", resolve);
    });
    const restore = installEmulatorSocketFence();
    try {
      const path =
        "/emulator/v1/projects/demo-dossierhub-reconciliation/databases/(default)/documents";
      const response = await fetch(`http://127.0.0.1:18080${path}`, {
        method: "DELETE",
      });
      expect(response.status).toBe(200);
      expect(await response.text()).toBe("local test server");
      expect(requests).toEqual([{ method: "DELETE", url: path }]);
    } finally {
      restore();
      server.closeAllConnections();
      await new Promise<void>((resolve, reject) =>
        server.close((error) => (error ? reject(error) : resolve())),
      );
    }
  });
  it.each([
    { host: "firestore.googleapis.com", port: 443 },
    { host: "storage.googleapis.com", port: 443 },
    { host: "169.254.169.254", port: 80 },
    { host: "127.0.0.1", port: 443 },
    { host: "localhost", port: 18080 },
    { path: "/tmp/forbidden-emulator-test-socket" },
  ])(
    "still blocks normalized createConnection arguments %j before connection",
    (options) => {
      const restore = installEmulatorSocketFence();
      try {
        expect(() => net.createConnection(options)).toThrow(
          "blocked non-emulator",
        );
      } finally {
        restore();
      }
    },
  );
});
