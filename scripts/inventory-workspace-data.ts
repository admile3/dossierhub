import { readFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import { inventory } from "./workspace-inventory/core";
import { fixtureReader, type Fixture } from "./workspace-inventory/fixture";
import { validateTarget, type Target } from "./workspace-inventory/target";
import {
  authenticatedGet,
  verifiedFirestoreReader,
  type ReadPort,
} from "./workspace-inventory/firestore-read";

export type Dependencies = {
  json: (path: string) => Promise<unknown>;
  live: (target: Target) => Promise<ReadPort>;
};
/** Exported for refusal tests; defaults never run merely by importing this module. */
export async function runInventory(args: string[], deps: Dependencies) {
  const values = new Map<string, string>();
  const flags = new Set<string>();
  for (let n = 0; n < args.length; n++) {
    const key = args[n];
    if (["--live", "--include-ids"].includes(key)) {
      if (flags.has(key)) throw Error("invalid_arguments");
      flags.add(key);
    } else if (
      ["--fixture", "--project", "--target", "--confirm"].includes(key)
    ) {
      if (values.has(key) || !args[n + 1] || args[n + 1].startsWith("--"))
        throw Error("invalid_arguments");
      values.set(key, args[++n]);
    } else throw Error("invalid_arguments");
  }
  if (values.has("--fixture")) {
    if (flags.has("--live") || values.size !== 1)
      throw Error("fixture_live_modes_are_exclusive");
    const input = await deps.json(values.get("--fixture")!);
    if (
      !input ||
      typeof input !== "object" ||
      !("documents" in input) ||
      !("accountUids" in input) ||
      !Array.isArray(input.accountUids) ||
      !input.accountUids.length ||
      input.accountUids.some(
        (v) => typeof v !== "string" || !/^[A-Za-z0-9_-]{1,128}$/.test(v),
      ) ||
      !input.documents ||
      typeof input.documents !== "object" ||
      Array.isArray(input.documents)
    )
      throw Error("invalid_fixture");
    return inventory(fixtureReader(input as Fixture), {
      projectId: "synthetic-fixture",
      source: "synthetic",
      accountUids: input.accountUids as string[],
      includeIds: flags.has("--include-ids"),
    });
  }
  if (
    !flags.has("--live") ||
    !values.has("--project") ||
    !values.has("--target") ||
    !values.has("--confirm")
  )
    throw Error("explicit_target_and_confirmation_required");
  const target = validateTarget(
    await deps.json(values.get("--target")!),
    values.get("--project")!,
    values.get("--confirm")!,
  );
  const reader = await deps.live(target);
  return inventory(reader, {
    projectId: target.projectId,
    databaseId: target.databaseId,
    accountUids: target.accountUids,
    source: "firestore",
    readTime: target.readTime,
    includeIds: flags.has("--include-ids"),
  });
}
async function main() {
  if (process.argv.slice(2).join(" ") === "--help") {
    console.log(
      "Offline: node --import tsx scripts/inventory-workspace-data.ts --fixture FILE\nFuture live (not authorized now): --live --project PROJECT --target REVIEWED_MANIFEST --confirm READ_ONLY:PROJECT:DATABASE [--include-ids]",
    );
    return;
  }
  const timeout = new AbortController();
  const timer = setTimeout(() => timeout.abort(), 5 * 60_000);
  timer.unref();
  try {
    const report = await runInventory(process.argv.slice(2), {
      json: async (path) => JSON.parse(await readFile(path, "utf8")) as unknown,
      live: async (target) => {
        // Deliberately not the application's Admin initializer. No Firestore SDK is loaded.
        const { applicationDefault } = await import("firebase-admin/app");
        const credential = applicationDefault();
        const getJSON = authenticatedGet(
          async () => (await credential.getAccessToken()).access_token,
          timeout.signal,
        );
        return verifiedFirestoreReader(target, getJSON);
      },
    });
    console.log(JSON.stringify(report, null, 2));
    if (report.completeness !== "enumerated") process.exitCode = 2;
  } finally {
    clearTimeout(timer);
  }
}
if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  void main().catch(() => {
    console.error(
      "Inventory refused or failed. Verify the reviewed nonproduction target, confirmation, effective read-only IAM and connectivity. No provider details are logged.",
    );
    process.exitCode = 1;
  });
}
