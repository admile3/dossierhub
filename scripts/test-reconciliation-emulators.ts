import { spawn } from "node:child_process";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createServer } from "node:net";
import {
  emulatorEnvironment,
  emulatorTarget,
} from "../integration/reconciliation/isolation";

async function main() {
  const isolated = emulatorEnvironment(process.env);
  if (Number(process.versions.node.split(".")[0]) !== 22)
    throw new Error("Use supported Node 22 for emulator integration tests");
  for (const port of [18080, 19199, 14405, 14505]) {
    await new Promise<void>((resolve, reject) => {
      const probe = createServer();
      probe.once("error", reject);
      probe.listen(port, "127.0.0.1", () => probe.close(() => resolve()));
    });
  }
  const home = await mkdtemp(join(tmpdir(), "dossierhub-emulator-"));
  // Keep only tooling/network trust settings, never the caller's ADC/config home.
  const env: NodeJS.ProcessEnv = {
    ...isolated,
    HOME: home,
    XDG_CONFIG_HOME: home,
    FIREBASE_CLI_DISABLE_UPDATE_CHECK: "true",
    FIREBASE_CLI_DISABLE_USAGE_REPORTING: "true",
  };
  for (const key of [
    "PATH",
    "JAVA_HOME",
    "TMPDIR",
    "NODE_EXTRA_CA_CERTS",
    "HTTPS_PROXY",
    "HTTP_PROXY",
    "NO_PROXY",
    "FIREBASE_EMULATORS_PATH",
  ])
    if (process.env[key]) env[key] = process.env[key];
  const child = spawn(
    process.execPath,
    [
      "node_modules/firebase-tools/lib/bin/firebase.js",
      "emulators:exec",
      "--non-interactive",
      "--config",
      "firebase.emulators.json",
      "--project",
      emulatorTarget.project,
      "--only",
      "firestore,storage",
      "node node_modules/vitest/vitest.mjs run --config vitest.emulators.config.mts",
    ],
    { env, stdio: "inherit" },
  );
  const stop = () => child.kill("SIGTERM");
  process.once("SIGTERM", stop);
  process.once("SIGINT", stop);
  try {
    process.exitCode = await new Promise<number>((resolve, reject) => {
      child.once("error", reject);
      child.once("exit", (code) => resolve(code ?? 1));
    });
  } finally {
    process.removeListener("SIGTERM", stop);
    process.removeListener("SIGINT", stop);
    await rm(home, { recursive: true, force: true });
  }
}
main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
