import ts from "typescript";
import { describe, it, expect, vi } from "vitest";
import { readFile } from "node:fs/promises";
import { execFileSync } from "node:child_process";
import {
  inventory,
  type InventoryOptions,
} from "../scripts/workspace-inventory/core";
import {
  fixtureReader,
  type Fixture,
} from "../scripts/workspace-inventory/fixture";
import {
  validateTarget,
  verifyProject,
} from "../scripts/workspace-inventory/target";
import {
  verifiedFirestoreReader,
  authenticatedGet,
  ReadFailure,
} from "../scripts/workspace-inventory/firestore-read";
import { runInventory } from "../scripts/inventory-workspace-data";
import example from "../scripts/workspace-inventory/fixtures/synthetic.json";
const uid = "synthetic-owner",
  wid = "W".repeat(20),
  wid2 = "V".repeat(20),
  tid = "T".repeat(20),
  rid = "R".repeat(20);
const options: InventoryOptions = {
  projectId: "synthetic-fixture",
  source: "synthetic",
  accountUids: [uid],
};
const base = `users/${uid}`;
const fresh = () => structuredClone(example) as Fixture;
const codes = (report: Awaited<ReturnType<typeof inventory>>) =>
  report.issues.map((i) => i.code);
async function report(fixture: Fixture, extra: Partial<InventoryOptions> = {}) {
  return inventory(fixtureReader(fixture), { ...options, ...extra });
}
const manifest = {
  version: 1,
  projectId: "dossierhub-preview-fixture",
  projectNumber: "123456789012",
  databaseId: "(default)",
  environment: "preview",
  accountUids: [uid],
  readOnlyPrincipalVerified: true,
  nonProductionReviewed: true,
};
const confirmation = `READ_ONLY:${manifest.projectId}:(default)`;
const target = () => validateTarget(manifest, manifest.projectId, confirmation);
const metadata = {
  projectId: manifest.projectId,
  name: `projects/${manifest.projectNumber}`,
  state: "ACTIVE",
  labels: { "dossierhub-environment": "preview" },
};
describe("offline inventory and redaction", () => {
  it("handles an empty account and missing preferences without inventing workspace data", async () => {
    const r = await report({ accountUids: [uid], documents: {} });
    expect(r.completeness).toBe("enumerated");
    expect(r.accounts[0]).toMatchObject({
      workspaces: [],
      records: [],
      primaryPreference: "missing",
      workspaceSelection: "missing",
    });
    expect(r.issues).toEqual([]);
  });
  it("detects multiple nonarchived tracks including paused, but not archived", async () => {
    const r = await report(fresh());
    const w = r.accounts[0].workspaces.find(
      (w) => w.cardinality === "conflict",
    )!;
    expect(w.tracks).toHaveLength(3);
    expect(w.tracks?.filter((t) => t.archived === false)).toHaveLength(2);
    expect(codes(r)).toContain("multiple_nonarchived_tracks");
    expect(r.accounts[0].primaryPreference).toBe("missing_track");
  });
  it.each(["active", "paused"])(
    "accepts one nonarchived %s track",
    async (status) => {
      const f = fresh();
      for (const [path, d] of Object.entries(f.documents))
        if (path.includes("/academicTracks/")) {
          if (d.id !== tid) delete f.documents[path];
          else d.status = status;
        }
      const r = await report(f);
      expect(
        r.accounts[0].workspaces.find((w) => w.tracks?.length === 1)
          ?.cardinality,
      ).toBe("one_current");
      expect(codes(r)).not.toContain("multiple_nonarchived_tracks");
    },
  );
  it("distinguishes no tracks from archived-only workspaces", async () => {
    const f = fresh();
    for (const d of Object.values(f.documents))
      if ("milestones" in d) d.archived = true;
    const r = await report(f);
    expect(r.accounts[0].workspaces.map((w) => w.cardinality).sort()).toEqual([
      "archived_only",
      "no_tracks",
    ]);
  });
  it("preserves record/requirement/task reference identities and reports missing targets and shared candidates", async () => {
    const r = await report(fresh());
    expect(codes(r)).toEqual(
      expect.arrayContaining(["reference_missing", "shared_record_candidate"]),
    );
    expect(
      r.accounts[0].references.some(
        (r) => r.kind === "task" && r.availability === "available",
      ),
    ).toBe(true);
    expect(
      r.accounts[0].records.find((r) => r.membership === "legacy_missing")
        ?.candidateWorkspaces,
    ).toHaveLength(2);
    expect(
      r.accounts[0].records.find((r) => r.membership === "observed")
        ?.observedWorkspaces,
    ).toHaveLength(2);
  });
  it("retains unassigned-event references without inferring workspace membership", async () => {
    const f = fresh();
    f.documents[`${base}/calendarEvents/${"E".repeat(20)}`].relatedRecords = [
      { type: "academicRecord", id: rid },
    ];
    const r = await report(f);
    expect(
      r.accounts[0].references.filter((r) => r.source.startsWith("event:")),
    ).toHaveLength(1);
    expect(codes(r)).toContain("unassigned_event");
  });
  it("does not expose narrative, names, credentials or raw IDs in the default report", async () => {
    const f = fresh();
    f.documents[`${base}/academicRecords/${rid}`].credential = "TOKEN_SENTINEL";
    f.documents[`${base}/academicRecords/${rid}`].email =
      "private@example.invalid";
    const out = JSON.stringify(await report(f));
    for (const text of [
      "TOKEN_SENTINEL",
      "SYNTHETIC_OMIT",
      "SYNTHETIC_PRIVATE",
      uid,
      wid,
      tid,
      rid,
      "private@example.invalid",
      "ownerUid",
      "displayName",
    ])
      expect(out).not.toContain(text);
  });
  it("private IDs are explicit and still exclude all names and contents", async () => {
    const out = JSON.stringify(await report(fresh(), { includeIds: true }));
    expect(out).toContain(wid);
    expect(out).not.toContain("SYNTHETIC_");
  });
  it("reports malformed ownership, references, membership and lifecycle without copying bad values", async () => {
    const f = fresh();
    f.documents[`${base}/academicRecords/${rid}`].workspaceIds = [
      "sensitive_bad_membership",
    ];
    f.documents[`${base}/academicRecords/${rid}`].ownerUid =
      "sensitive_foreign_owner";
    const t =
      f.documents[`${base}/academicWorkspaces/${wid}/academicTracks/${tid}`];
    t.status = "sensitive_bad_status";
    const other =
      f.documents[
        `${base}/academicWorkspaces/${wid}/academicTracks/${"P".repeat(20)}`
      ];
    (other.milestones as { tasks: unknown[] }[])[0].tasks = [
      {
        workspaceId: wid2,
        requirementId: "Q".repeat(20),
        taskId: "K".repeat(20),
      },
    ];
    const r = await report(f);
    expect(codes(r)).toEqual(
      expect.arrayContaining([
        "invalid_record",
        "malformed_membership",
        "invalid_track",
        "cross_workspace_or_malformed_reference",
      ]),
    );
    expect(JSON.stringify(r)).not.toContain("sensitive_");
  });
  it.each([
    [{ workspaceId: null, trackId: null }, "cleared"],
    [{ workspaceId: "bad", trackId: tid }, "malformed"],
    [{ workspaceId: "X".repeat(20), trackId: tid }, "missing_workspace"],
    [{ workspaceId: wid, trackId: "H".repeat(20) }, "archived_track"],
    [{ workspaceId: wid, trackId: tid }, "valid"],
  ])("classifies primary preference %s", async (pref, status) => {
    const f = fresh();
    f.documents[`${base}/preferences/academicTrack`] = pref;
    expect((await report(f)).accounts[0].primaryPreference).toBe(status);
  });
  it("classifies an archived primary workspace without repairing either preference", async () => {
    const f = fresh();
    f.documents[`${base}/preferences/academicTrack`] = {
      workspaceId: wid,
      trackId: tid,
    };
    f.documents[`${base}/academicWorkspaces/${wid}`].status = "archived";
    const before = JSON.stringify(f);
    const r = await report(f);
    expect(r.accounts[0].primaryPreference).toBe("archived_workspace");
    expect(r.accounts[0].workspaceSelection).toBe("archived_workspace");
    expect(JSON.stringify(f)).toBe(before);
  });
  it("is deterministic regardless of source document insertion order", async () => {
    const a = fresh(),
      b = fresh();
    b.documents = Object.fromEntries(Object.entries(b.documents).reverse());
    expect(await report(a)).toEqual(await report(b));
  });
  it("enumerates large inventories across all pages", async () => {
    const f: Fixture = { accountUids: [uid], documents: {} };
    for (let n = 0; n < 1100; n++) {
      const id = String(n).padStart(20, "0");
      f.documents[`${base}/academicRecords/${id}`] = {
        id,
        ownerUid: uid,
        schemaVersion: 1,
        status: "active",
      };
    }
    const r = await report(f);
    expect(r.accounts[0].records).toHaveLength(1100);
    expect(r.completeness).toBe("enumerated");
    expect(r.totals.pages).toBeGreaterThan(40);
  });
  it("marks limits and permission errors partial rather than declaring missing or empty data", async () => {
    const r = await report(fresh(), { maxDocuments: 3 });
    expect(r.completeness).toBe("partial");
    expect(codes(r)).toContain("budget_exhausted");
    expect(r.accounts[0].primaryPreference).toBe("unverified");
    const port = fixtureReader(fresh());
    port.list = vi
      .fn()
      .mockRejectedValue(new Error("SECRET credential response"));
    const denied = await inventory(port, options);
    expect(denied.completeness).toBe("partial");
    expect(JSON.stringify(denied)).not.toContain("SECRET");
  });
  it("rejects repeated pagination tokens without looping", async () => {
    const port = fixtureReader(fresh());
    port.list = vi.fn().mockResolvedValue({ documents: [], next: "same" });
    const r = await inventory(port, options);
    expect(r.completeness).toBe("partial");
    expect(codes(r)).toContain("repeated_page_token");
  });
  it("bounds reference processing and reports incomplete evidence", async () => {
    const r = await report(fresh(), { maxReferences: 1 });
    expect(r.completeness).toBe("partial");
    expect(codes(r)).toContain("reference_budget_exhausted");
    expect(r.totals.references).toBe(1);
  });
});
describe("execution gates and mocked resource reads", () => {
  it.each([
    {},
    { ...manifest, readOnlyPrincipalVerified: false },
    { ...manifest, nonProductionReviewed: false },
    { ...manifest, environment: "production" },
    { ...manifest, projectId: "dossierhub-6a2e3" },
    { ...manifest, accountUids: [] },
    { ...manifest, accountUids: ["../other"] },
    { ...manifest, projectNumber: "bad" },
    { ...manifest, readTime: "yesterday" },
    { ...manifest, databaseId: "../x" },
  ])("refuses invalid or production manifests", (m) => {
    expect(() =>
      validateTarget(
        m,
        "projectId" in m ? String(m.projectId) : manifest.projectId,
        confirmation,
      ),
    ).toThrow();
  });
  it("requires exact project matching, confirmation and unique accounts", () => {
    expect(() =>
      validateTarget(manifest, "other-project", confirmation),
    ).toThrow();
    expect(() => validateTarget(manifest, manifest.projectId, "yes")).toThrow();
    expect(() =>
      validateTarget(
        { ...manifest, accountUids: [uid, uid] },
        manifest.projectId,
        confirmation,
      ),
    ).toThrow();
    expect(target().projectId).toBe(manifest.projectId);
  });
  it.each([
    { ...metadata, projectId: "other-project" },
    { ...metadata, name: "projects/999999" },
    { ...metadata, state: "DELETE_REQUESTED" },
    { ...metadata, labels: {} },
    { ...metadata, labels: { "dossierhub-environment": "production" } },
  ])("refuses unverified remote metadata", (m) => {
    expect(() => verifyProject(target(), m)).toThrow();
  });
  it("performs no Firestore read until project metadata is verified", async () => {
    const get = vi.fn().mockResolvedValue({});
    await expect(verifiedFirestoreReader(target(), get)).rejects.toThrow();
    expect(get).toHaveBeenCalledTimes(1);
    expect(get.mock.calls[0][0]).toContain(
      "cloudresourcemanager.googleapis.com",
    );
  });
  it("refuses the known production project before even requesting verification", async () => {
    const get = vi.fn();
    await expect(
      verifiedFirestoreReader(
        { ...target(), projectId: "dossierhub-6a2e3" },
        get,
      ),
    ).rejects.toThrow();
    expect(get).not.toHaveBeenCalled();
  });
  it("uses only GET, refuses redirects/foreign paths and masks known fields", async () => {
    const urls: string[] = [];
    const request = vi.fn(
      async (url: string | URL | Request, init?: RequestInit) => {
        urls.push(String(url));
        expect(init?.method).toBe("GET");
        expect(init?.redirect).toBe("error");
        return new Response(
          JSON.stringify(
            String(url).includes("cloudresourcemanager")
              ? metadata
              : { documents: [] },
          ),
        );
      },
    );
    const get = authenticatedGet(
      async () => "SYNTHETIC_TOKEN",
      new AbortController().signal,
      request as typeof fetch,
    );
    const port = await verifiedFirestoreReader(target(), get);
    await port.list(`${base}/academicRecords`, ["id", "status"], "next");
    expect(urls[1]).toContain("mask.fieldPaths=id");
    expect(urls[1]).toContain("pageSize=25");
    expect(urls[1]).toContain("pageToken=next");
    await expect(
      port.list("users/foreign/academicRecords", ["id"]),
    ).rejects.toThrow();
    await expect(
      port.list(`${base}/academicRecords/${rid}/attachments`, ["id"]),
    ).rejects.toThrow();
    expect(request).toHaveBeenCalledTimes(2);
    await expect(get("https://evil.invalid/steal")).rejects.toThrow();
  });
  it("distinguishes missing preferences from permission errors without retaining provider data", async () => {
    const get = vi.fn(async (url: string): Promise<unknown> =>
      url.includes("cloudresourcemanager")
        ? metadata
        : Promise.reject(new ReadFailure("not_found")),
    );
    const port = await verifiedFirestoreReader(target(), get);
    expect(
      await port.get(`${base}/preferences/academicTrack`, ["workspaceId"]),
    ).toBeNull();
    get.mockRejectedValue(new ReadFailure("permission_denied"));
    await expect(
      port.get(`${base}/preferences/academicTrack`, ["workspaceId"]),
    ).rejects.toThrow("permission_denied");
  });
  it("validates REST resource scope and decodes selected array metadata", async () => {
    const name = `projects/${manifest.projectId}/databases/(default)/documents/${base}/academicRecords/${rid}`;
    const get = vi.fn(async (url: string): Promise<unknown> =>
      url.includes("cloudresourcemanager")
        ? metadata
        : {
            documents: [
              {
                name,
                fields: {
                  workspaceIds: {
                    arrayValue: { values: [{ stringValue: wid }] },
                  },
                  schemaVersion: { integerValue: "1" },
                },
              },
            ],
          },
    );
    const port = await verifiedFirestoreReader(target(), get);
    expect(
      (await port.list(`${base}/academicRecords`, ["workspaceIds"]))
        .documents[0].data,
    ).toEqual({ workspaceIds: [wid], schemaVersion: 1 });
    get.mockResolvedValue({
      documents: [{ name: name.replace(uid, "foreign"), fields: {} }],
    });
    await expect(
      port.list(`${base}/academicRecords`, ["id"]),
    ).rejects.toThrow();
  });
  it("refuses unsupported CLI modes before credential setup", async () => {
    const deps = { json: vi.fn(), live: vi.fn() };
    for (const args of [
      [],
      ["--live"],
      ["--apply"],
      ["--fixture", "x", "--live"],
      ["--live", "--project", "p", "--project", "q"],
    ])
      await expect(runInventory(args, deps)).rejects.toThrow();
    expect(deps.live).not.toHaveBeenCalled();
  });
  it("does not initialize credentials when confirmation or target is invalid", async () => {
    const deps = { json: vi.fn().mockResolvedValue(manifest), live: vi.fn() };
    await expect(
      runInventory(
        [
          "--live",
          "--project",
          manifest.projectId,
          "--target",
          "local",
          "--confirm",
          "wrong",
        ],
        deps,
      ),
    ).rejects.toThrow();
    expect(deps.live).not.toHaveBeenCalled();
  });
  it("offline mode cannot initialize live transport", async () => {
    const deps = { json: vi.fn().mockResolvedValue(fresh()), live: vi.fn() };
    const r = await runInventory(["--fixture", "local"], deps);
    expect(r.source).toBe("synthetic");
    expect(deps.live).not.toHaveBeenCalled();
  });
  it("the executable refuses an unconfirmed run without requesting credentials", () => {
    expect(() =>
      execFileSync(
        process.execPath,
        ["--import", "tsx", "scripts/inventory-workspace-data.ts"],
        { stdio: "pipe" },
      ),
    ).toThrow();
  });
});
it("contains no application repair imports or Firestore mutation paths", async () => {
  const names = [
    "scripts/inventory-workspace-data.ts",
    "scripts/workspace-inventory/core.ts",
    "scripts/workspace-inventory/firestore-read.ts",
    "scripts/workspace-inventory/fixture.ts",
    "scripts/workspace-inventory/target.ts",
  ];
  for (const name of names) {
    const source = await readFile(name, "utf8");
    expect(source).not.toMatch(
      /from ["'][^"']*(?:src\/|@google-cloud\/firestore|firebase-admin\/firestore|firebase\/firestore)/,
    );
    const ast = ts.createSourceFile(name, source, ts.ScriptTarget.Latest, true);
    function visit(node: ts.Node) {
      if (ts.isCallExpression(node)) {
        if (ts.isPropertyAccessExpression(node.expression)) {
          const method = node.expression.name.text;
          if (
            [
              "runTransaction",
              "collection",
              "doc",
              "batch",
              "commit",
              "create",
              "update",
              "delete",
              "setDoc",
              "updateDoc",
              "deleteDoc",
              "writeFile",
              "set",
            ].includes(method)
          ) {
            const receiver = node.expression.expression;
            const hash =
              method === "update" &&
              ts.isCallExpression(receiver) &&
              receiver.expression.getText(ast) === "createHash";
            const localSet =
              method === "set" &&
              [
                "values",
                "tracks",
                "trackComplete",
                "reqComplete",
                "requirements",
                "candidates",
                "u.searchParams",
              ].includes(receiver.getText(ast));
            expect(
              hash || localSet,
              `${name}: unexpected ${method} capability`,
            ).toBe(true);
          }
        }
        if (["request", "fetch"].includes(node.expression.getText(ast))) {
          expect(node.arguments[1]?.getText(ast)).toMatch(/method: "GET"/);
          expect(node.arguments[1]?.getText(ast)).toMatch(/redirect: "error"/);
        }
      }
      ts.forEachChild(node, visit);
    }
    visit(ast);
  }
  const port = fixtureReader(fresh());
  expect(Object.keys(port).sort()).toEqual(["get", "list"]);
});

it("generates the committed synthetic report exactly through the offline executable", async () => {
  const stdout = execFileSync(
    process.execPath,
    [
      "--import",
      "tsx",
      "scripts/inventory-workspace-data.ts",
      "--fixture",
      "scripts/workspace-inventory/fixtures/synthetic.json",
    ],
    { encoding: "utf8" },
  );
  const committed = JSON.parse(
    await readFile(
      "docs/design/examples/dossierhub-workspace-inventory-synthetic.json",
      "utf8",
    ),
  );
  expect(JSON.parse(stdout)).toEqual(committed);
  expect(committed.source).toBe("synthetic");
});
it("requires the referenced task to exist under the specified requirement, not another parent", async () => {
  const f = fresh();
  const q =
    f.documents[
      `${base}/academicWorkspaces/${wid}/requirements/${"Q".repeat(20)}`
    ];
  q.tasks = [];
  f.documents[
    `${base}/academicWorkspaces/${wid}/requirements/${"B".repeat(20)}`
  ] = { ...q, id: "B".repeat(20), tasks: [{ id: "K".repeat(20) }] };
  const result = await report(f);
  expect(
    result.accounts[0].references
      .filter((r) => r.kind === "task")
      .every((r) => r.availability === "missing"),
  ).toBe(true);
});
it("passes optional readTime through every Firestore request without inferring a timestamp", async () => {
  const t = { ...target(), readTime: "2026-11-10T12:00:00Z" };
  const get = vi.fn(async (url: string): Promise<unknown> =>
    url.includes("cloudresourcemanager") ? metadata : { documents: [] },
  );
  const port = await verifiedFirestoreReader(t, get);
  await port.list(`${base}/academicWorkspaces`, ["id"]);
  expect(new URL(get.mock.calls[1][0]).searchParams.get("readTime")).toBe(
    t.readTime,
  );
});

it("handles an otherwise empty workspace with a single clean track", async () => {
  const f: Fixture = {
    accountUids: [uid],
    documents: {
      [`${base}/academicWorkspaces/${wid}`]: {
        id: wid,
        ownerUid: uid,
        schemaVersion: 1,
        type: "tenure",
        status: "active",
      },
      [`${base}/academicWorkspaces/${wid}/academicTracks/${tid}`]: {
        id: tid,
        ownerUid: uid,
        workspaceId: wid,
        schemaVersion: 1,
        status: "active",
        archived: false,
        revision: 1,
        milestones: [],
      },
    },
  };
  const result = await report(f);
  expect(result.accounts[0].workspaces[0].cardinality).toBe("one_current");
  expect(result.issues).toEqual([]);
  delete f.documents[`${base}/academicWorkspaces/${wid}/academicTracks/${tid}`];
  expect((await report(f)).accounts[0].workspaces[0].cardinality).toBe(
    "no_tracks",
  );
});

it("rejects malformed enum arrays and objects without coercion or narrative leakage", async () => {
  const f = fresh();
  f.documents[`${base}/academicWorkspaces/${wid}`].status = ["active"];
  f.documents[`${base}/academicRecords/${rid}`].status = {
    toString: "PRIVATE_SENTINEL",
  };
  const result = await report(f);
  expect(result.completeness).toBe("partial");
  expect(codes(result)).toEqual(
    expect.arrayContaining(["invalid_workspace", "invalid_record"]),
  );
  expect(JSON.stringify(result)).not.toContain("PRIVATE_SENTINEL");
});
