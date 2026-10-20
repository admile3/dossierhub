import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { generateKeyPairSync } from "node:crypto";
import { once } from "node:events";
import { existsSync } from "node:fs";
import { createServer } from "node:net";
import { setTimeout as delay } from "node:timers/promises";
import test from "node:test";

// Run after next build. Exercise the actual Turbopack server, not Vitest's ESM
// transform, with the Node capability missing in the affected deployment.
test(
  "built authentication routes work without native require(ESM)",
  { timeout: 30000 },
  async (t) => {
    assert.ok(
      existsSync(".next/BUILD_ID"),
      "Run npm run build before this test",
    );
    const listener = createServer();
    listener.listen(0, "127.0.0.1");
    await once(listener, "listening");
    const port = listener.address().port;
    await new Promise((resolve, reject) =>
      listener.close((error) => (error ? reject(error) : resolve())),
    );

    // Synthetic constructor credentials only. The server cannot connect anywhere,
    // including Firebase, metadata or token services; no real credentials inherit.
    const { privateKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
    const noNetwork = `import net from 'node:net'; net.Socket.prototype.connect = function() { throw new Error('Auth smoke server blocked outbound network'); };`;
    const child = spawn(
      process.execPath,
      [
        "--no-experimental-require-module",
        "--import",
        `data:text/javascript;base64,${Buffer.from(noNetwork).toString("base64")}`,
        "node_modules/next/dist/bin/next",
        "start",
        "--hostname",
        "127.0.0.1",
        "--port",
        String(port),
      ],
      {
        env: {
          PATH: process.env.PATH,
          NODE_ENV: "production",
          NEXT_TELEMETRY_DISABLED: "1",
          AUTH_ORIGIN: "https://dossierhub.example",
          FIREBASE_ADMIN_PROJECT_ID: "dossierhub-6a2e3",
          FIREBASE_ADMIN_STORAGE_BUCKET: "dossierhub-6a2e3.firebasestorage.app",
          FIREBASE_ADMIN_CLIENT_EMAIL: "synthetic@example.invalid",
          FIREBASE_ADMIN_PRIVATE_KEY: privateKey
            .export({ format: "pem", type: "pkcs8" })
            .toString(),
        },
        stdio: ["ignore", "pipe", "pipe"],
      },
    );
    let output = "";
    for (const stream of [child.stdout, child.stderr])
      stream.on("data", (chunk) => {
        output = (output + chunk).slice(-64000);
      });
    const exited = once(child, "exit");
    t.after(async () => {
      child.kill("SIGTERM");
      const timer = setTimeout(() => child.kill("SIGKILL"), 5000);
      try {
        await exited;
      } finally {
        clearTimeout(timer);
      }
    });
    const base = `http://127.0.0.1:${port}`;
    let ready = false;
    for (let attempt = 0; attempt < 100; attempt++) {
      if (child.exitCode !== null) break;
      if (output.includes("Ready in")) {
        ready = true;
        break;
      }
      await delay(100);
    }
    assert.ok(ready, `Next server did not start: ${output}`);
    const request = (path, options = {}) =>
      fetch(base + path, {
        ...options,
        redirect: "manual",
        signal: AbortSignal.timeout(10000),
      });

    await t.test(
      "login renders instead of failing while importing Admin Auth",
      async () => {
        const response = await request("/login");
        assert.equal(response.status, 200, output);
        assert.match(await response.text(), /Sign in to DossierHub/);
      },
    );
    await t.test(
      "invalid session cookies still fail closed using real bundled SDK constructors",
      async () => {
        const response = await request("/login", {
          headers: { Cookie: "__Host-dossierhub-session=not-a-session-token" },
        });
        assert.equal(response.status, 200, output);
        assert.match(await response.text(), /Sign in to DossierHub/);
      },
    );
    await t.test("protected pages still redirect anonymous users", async () => {
      for (const path of [
        "/dashboard",
        "/library",
        "/academic-workspaces",
        "/library?record=AAAAAAAAAAAAAAAAAAAA",
        "/library?record=AAAAAAAAAAAAAAAAAAAA&attachment=bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb",
      ]) {
        const response = await request(path);
        assert.equal(response.status, 307, output);
        assert.ok(response.headers.get("location")?.endsWith("/login"));
        await response.body?.cancel();
      }
    });
    await t.test("record APIs still reject anonymous requests", async () => {
      for (const path of [
        "/api/academic-records",
        "/api/academic-records/summary",
        "/api/academic-workspaces",
        "/api/academic-records/AAAAAAAAAAAAAAAAAAAA/attachments/bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb",
      ]) {
        const response = await request(path);
        assert.equal(response.status, 401, output);
        await response.body?.cancel();
      }
      const reference = await request("/api/references/resolve", {
        method: "POST",
        headers: {
          Origin: "https://dossierhub.example",
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          type: "academicRecord",
          id: "AAAAAAAAAAAAAAAAAAAA",
        }),
      });
      assert.equal(reference.status, 401, output);
      await reference.body?.cancel();
    });
    assert.doesNotMatch(
      output,
      /ERR_REQUIRE_ESM|Auth smoke server blocked outbound network/,
    );
  },
);
