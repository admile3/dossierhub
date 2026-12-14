import { beforeEach, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
const state = vi.hoisted(() => ({
  session: vi.fn(),
  profile: vi.fn(),
  paths: [] as string[],
  store: new Map<string, Record<string, unknown>>(),
  sequence: 0,
  failWrite: false,
  readRequirement: vi.fn(),
  resolveReference: vi.fn(),
}));
vi.mock("@/lib/auth/session", () => ({ currentSession: state.session }));
vi.mock("@/lib/data/user-profile", () => ({
  ownProfile: state.profile,
  AccountUnavailableError: class extends Error {},
}));
vi.mock("firebase-admin/firestore", () => ({
  FieldPath: { documentId: () => "__name__" },
  FieldValue: {
    serverTimestamp: () => ({ toDate: () => new Date("2026-10-20T12:00:00Z") }),
  },
}));
vi.mock("@/lib/firebase/admin", () => {
  const snapshot = (path: string) => ({
    id: path.split("/").at(-1),
    exists: state.store.has(path),
    data: () => state.store.get(path),
  });
  const historyQuery = (
    path: string,
    cursor = Infinity,
    limit = Infinity,
  ): Record<string, unknown> => {
    const query = {
      orderBy: () => query,
      startAfter: (value: number) => historyQuery(path, value, limit),
      limit: (value: number) => historyQuery(path, cursor, value),
      select: () => query,
      get: async () => ({
        docs: [...state.store.entries()]
          .filter(
            ([key, value]) =>
              key.startsWith(path + "/") &&
              !key.slice(path.length + 1).includes("/") &&
              Number(value.revision) < cursor,
          )
          .sort((a, b) => Number(b[1].revision) - Number(a[1].revision))
          .slice(0, limit)
          .map(([key]) => snapshot(key)),
      }),
    };
    return query;
  };
  const ref = (path: string) => {
    state.paths.push(path);
    return {
      path,
      id: path.split("/").at(-1),
      get: async () => snapshot(path),
      collection: (name: string) => ({
        ...historyQuery(`${path}/${name}`),
        doc: (id: string) => ref(`${path}/${name}/${id}`),
      }),
      create: async (fields: Record<string, unknown>) => {
        if (state.failWrite) throw Error("private SDK failure");
        state.store.set(path, fields);
      },
    };
  };
  return {
    adminServices: () => ({
      db: {
        doc: ref,
        collection: (path: string) => {
          state.paths.push(path);
          const build = (
            filter?: [string, unknown],
            cursor = "",
            limit = Infinity,
          ) => {
            const query = {
              doc: (id?: string) =>
                ref(
                  `${path}/${id ?? "W" + (++state.sequence).toString().padStart(19, "0")}`,
                ),
              where: (field: string, _op: string, value: unknown) =>
                build([field, value], cursor, limit),
              orderBy: () => query,
              select: () => query,
              startAfter: (value: string) => build(filter, value, limit),
              limit: (value: number) => build(filter, cursor, value),
              get: async () => ({
                docs: [...state.store.entries()]
                  .filter(
                    ([key, value]) =>
                      key.startsWith(path + "/") &&
                      !key.slice(path.length + 1).includes("/") &&
                      (!filter || value[filter[0]] === filter[1]) &&
                      key.split("/").at(-1)! > cursor,
                  )
                  .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
                  .slice(0, limit)
                  .map(([key]) => snapshot(key)),
              }),
            };
            return query;
          };
          return build();
        },
        runTransaction: async (fn: (tx: unknown) => Promise<void>) => {
          for (let attempt = 0; attempt < 5; attempt++) {
            const writes: (() => void)[] = [];
            const observed = new Map<string, unknown>();
            const result = await fn({
              get: async (r: {
                path?: string;
                get: () => Promise<unknown>;
              }) => {
                if (writes.length) throw Error("Transaction read after write");
                if (r.path) observed.set(r.path, state.store.get(r.path));
                return r.get();
              },
              getAll: async (
                ...refs: { path: string; get: () => Promise<unknown> }[]
              ) => {
                if (writes.length) throw Error("Transaction read after write");
                refs.forEach((r) =>
                  observed.set(r.path, state.store.get(r.path)),
                );
                return Promise.all(refs.map((r) => r.get()));
              },
              create: (r: { path: string }, fields: Record<string, unknown>) =>
                writes.push(() => {
                  if (state.store.has(r.path)) throw Error("Already exists");
                  state.store.set(r.path, fields);
                }),
              update: (r: { path: string }, fields: Record<string, unknown>) =>
                writes.push(() => {
                  state.store.set(r.path, {
                    ...state.store.get(r.path),
                    ...fields,
                  });
                }),
              set: (r: { path: string }, fields: Record<string, unknown>) =>
                writes.push(() => {
                  state.store.set(r.path, fields);
                }),
            });
            if (
              [...observed].some(
                ([path, value]) => state.store.get(path) !== value,
              )
            )
              continue;
            if (state.failWrite && writes.length)
              throw Error("private SDK failure");
            const backup = new Map(state.store);
            try {
              writes.forEach((write) => write());
            } catch (error) {
              state.store = backup;
              throw error;
            }
            return result;
          }
          throw Error("Transaction retry limit");
        },
      },
    }),
  };
});

vi.mock("@/lib/data/requirements", () => ({
  readRequirementSummary: state.readRequirement,
}));
vi.mock("@/lib/data/references", () => ({
  resolveItemReference: state.resolveReference,
}));
import {
  resolveMilestoneReferences,
  listAcademicTrackHistory,
  createAcademicTrack,
  readAcademicTrack,
  changeAcademicTrack,
  listAcademicTracks,
  selectPrimaryAcademicTrack,
  readPrimaryAcademicTrack,
  readWorkspaceAcademicTrack,
} from "@/lib/data/academic-tracks";
import { changeAcademicWorkspace } from "@/lib/data/academic-workspaces";
import {
  trackInputSchema,
  milestoneFieldsSchema,
  trackProgress,
  trackCreateSchema,
  primaryTrackSchema,
} from "@/schemas/academic-track";
import { instantiateTrackTemplate } from "@/schemas/academic-track-templates";
import {
  GET,
  POST,
} from "@/app/api/academic-workspaces/[workspaceId]/tracks/route";
import {
  PATCH,
  GET as readTrackGET,
} from "@/app/api/academic-workspaces/[workspaceId]/tracks/[trackId]/route";
import { RecordAccessError } from "@/lib/data/academic-records";

const wid = "A".repeat(20),
  other = "B".repeat(20),
  rid = "R".repeat(20),
  mid = "M".repeat(20);
const workspacePath = `users/owner/academicWorkspaces/${wid}`;
const trackPath = (id: string) => `${workspacePath}/academicTracks/${id}`;
const preference = "users/owner/preferences/academicTrack";
const context = { params: Promise.resolve({ workspaceId: wid }) };
const creation = {
  template: { id: "phd_completion", version: 1 },
  fields: { name: "My doctorate", type: "phd_completion" },
};
const request = (body: unknown, origin = "https://dossierhub.test") =>
  new Request(`https://dossierhub.test/api/academic-workspaces/${wid}/tracks`, {
    method: "POST",
    headers: { origin, "content-type": "application/json" },
    body: JSON.stringify(body),
  });
function editable(track: Awaited<ReturnType<typeof readAcademicTrack>>) {
  const milestones = track.milestones.map((m) =>
    Object.fromEntries(
      Object.keys(milestoneFieldsSchema.shape)
        .concat("id")
        .map((k) => [k, m[k as keyof typeof m]]),
    ),
  );
  return trackInputSchema.parse({
    ...Object.fromEntries(
      Object.keys(trackInputSchema.shape).map((k) => [
        k,
        track[k as keyof typeof track],
      ]),
    ),
    milestones,
  });
}
async function create() {
  const { id } = await createAcademicTrack(wid, creation);
  return readAcademicTrack(wid, id);
}
beforeEach(() => {
  vi.clearAllMocks();
  state.store.clear();
  state.paths.length = 0;
  state.sequence = 0;
  state.failWrite = false;
  state.session.mockResolvedValue({ uid: "owner" });
  state.profile.mockResolvedValue({});
  state.store.set(workspacePath, {
    id: wid,
    ownerUid: "owner",
    schemaVersion: 1,
    status: "active",
    name: "Tenure",
    type: "tenure",
    createdAt: { toDate: () => new Date("2026-10-20T12:00:00Z") },
    updatedAt: { toDate: () => new Date("2026-10-20T12:00:00Z") },
  });
});
it("instantiates all versioned templates and an explicitly blank track without official claims", () => {
  for (const id of [
    "phd_completion",
    "tenure",
    "academic_promotion",
    "blank",
  ] as const) {
    let seq = 0;
    const track = instantiateTrackTemplate(
      { id, version: 1 },
      {
        name: "Custom",
        type: "custom",
        description: "",
        status: "active",
        startDate: "",
        targetDate: "",
      },
      () => String(++seq).padStart(20, "0"),
    );
    expect(track.milestones).toHaveLength(id === "blank" ? 0 : 5);
    expect(
      new Set([...track.phases, ...track.milestones].map((x) => x.id)).size,
    ).toBe(track.phases.length + track.milestones.length);
    expect(
      track.milestones.every(
        (m) =>
          m.completionStatus === "not_completed" &&
          m.institutionalStatus === "not_submitted",
      ),
    ).toBe(true);
  }
  expect(() =>
    trackCreateSchema.parse({
      ...creation,
      template: { id: "tenure", version: 3 },
    }),
  ).toThrow();
});
it("creates owned track/history and retries a stable creation identity without duplication", async () => {
  const input = { ...creation, creationId: rid };
  await createAcademicTrack(wid, input);
  await createAcademicTrack(wid, input);
  const track = await readAcademicTrack(wid, rid);
  expect(track).toMatchObject({
    id: rid,
    ownerUid: "owner",
    workspaceId: wid,
    revision: 1,
    template: { id: "phd_completion", version: 1 },
    archived: false,
  });
  expect(track.milestones[0]).toMatchObject({
    completionProvenance: "user_reported",
    institutionalProvenance: "user_reported",
    completionReportedAt: null,
  });
  expect(state.store.has(trackPath(rid) + "/history/1")).toBe(true);
  await expect(
    createAcademicTrack(wid, {
      ...input,
      fields: { ...creation.fields, name: "Different" },
    }),
  ).rejects.toMatchObject({ status: 409 });
  expect((await readAcademicTrack(wid, rid)).revision).toBe(1);
});
it("allows template customization, phase changes, adding/removing/reordering without changing existing milestone IDs", async () => {
  let track = await create();
  const original = track.milestones.map((m) => m.id);
  const fields = editable(track);
  fields.name = "My plan";
  fields.phases[0].name = "My phase";
  fields.milestones[0].title = "Custom title";
  fields.milestones[0].phaseId = fields.phases[1].id;
  await changeAcademicTrack(wid, track.id, {
    action: "edit",
    revision: 1,
    fields,
  });
  track = await readAcademicTrack(wid, track.id);
  expect(track.milestones.map((m) => m.id)).toEqual(original);
  const result = await changeAcademicTrack(wid, track.id, {
    action: "milestone-save",
    revision: 2,
    fields: { title: "New milestone" },
  });
  expect(result.milestoneId).toMatch(/^[A-Za-z0-9]{20}$/);
  track = await readAcademicTrack(wid, track.id);
  const order = track.milestones.map((m) => m.id).reverse();
  await changeAcademicTrack(wid, track.id, {
    action: "milestone-reorder",
    revision: 3,
    milestoneIds: order,
  });
  expect(
    (await readAcademicTrack(wid, track.id)).milestones.map((m) => m.id),
  ).toEqual(order);
  await changeAcademicTrack(wid, track.id, {
    action: "milestone-remove",
    revision: 4,
    milestoneId: result.milestoneId,
  });
  expect((await readAcademicTrack(wid, track.id)).milestones).toHaveLength(5);
  expect(state.store.has(trackPath(track.id) + "/history/5")).toBe(true);
});
it("keeps completion and institutional decisions independent with trusted user-reported provenance", async () => {
  let track = await create();
  const fields = editable(track);
  fields.milestones[0].institutionalStatus = "accepted";
  fields.milestones[0].reviewingBody = "External committee";
  fields.milestones[0].decisionDate = "2026-10-30";
  await changeAcademicTrack(wid, track.id, {
    action: "edit",
    revision: 1,
    fields,
  });
  track = await readAcademicTrack(wid, track.id);
  expect(trackProgress(track.milestones).percent).toBe(0);
  expect(track.milestones[0].institutionalReportedAt).toBeTruthy();
  fields.milestones[0].completionStatus = "completed";
  await changeAcademicTrack(wid, track.id, {
    action: "edit",
    revision: 2,
    fields,
  });
  track = await readAcademicTrack(wid, track.id);
  expect(trackProgress(track.milestones)).toMatchObject({
    complete: 1,
    total: 5,
    percent: 20,
    institutional: { accepted: 1 },
  });
  expect(track.milestones[0].completionReportedAt).toBeTruthy();
  fields.milestones[0].completionStatus = "not_completed";
  await changeAcademicTrack(wid, track.id, {
    action: "edit",
    revision: 3,
    fields,
  });
  track = await readAcademicTrack(wid, track.id);
  expect(track.milestones[0]).toMatchObject({
    completionReportedAt: null,
    institutionalStatus: "accepted",
    institutionalProvenance: "user_reported",
  });
});
it("calculates exact rounded self-reported completion, null empty progress and archived exclusion", () => {
  expect(trackProgress([])).toMatchObject({ percent: null, total: 0 });
  const m = milestoneFieldsSchema.parse({ title: "Goal" });
  expect(
    trackProgress([{ ...m, completionStatus: "completed" }, m, m]).percent,
  ).toBe(33);
  expect(
    trackProgress(
      [{ ...m, archived: true, completionStatus: "completed" }, m],
      true,
    ),
  ).toMatchObject({ percent: 0, total: 1, archived: true, eligible: false });
  for (const institutionalStatus of [
    "not_submitted",
    "pending_review",
    "accepted",
    "revisions_requested",
    "rejected",
    "not_applicable",
  ] as const)
    expect(trackProgress([{ ...m, institutionalStatus }]).percent).toBe(0);
});
it("rejects forged verification, provenance, identities, unknown statuses and invalid dates before saving", async () => {
  const track = await create(),
    fields = editable(track);
  for (const change of [
    { verified: true },
    { ownerUid: "foreign" },
    { completionProvenance: "institution_verified" },
    { institutionalStatus: "verified" },
    { decisionDate: "2026-02-30" },
    { completionStatus: "in_progress" },
  ]) {
    await expect(
      changeAcademicTrack(wid, track.id, {
        action: "edit",
        revision: 1,
        fields: {
          ...fields,
          milestones: [{ ...fields.milestones[0], ...change }],
        },
      }),
    ).rejects.toThrow();
  }
  await expect(
    changeAcademicTrack(wid, track.id, {
      action: "edit",
      revision: 1,
      fields: { ...fields, verified: true },
    }),
  ).rejects.toThrow();
  expect((await readAcademicTrack(wid, track.id)).revision).toBe(1);
});
it("validates milestone count, IDs, order, phase membership, dates and reference budgets", () => {
  const base = { name: "Track", type: "custom" };
  const m = { id: mid, title: "Goal" };
  expect(
    trackInputSchema.parse({
      ...base,
      milestones: Array.from({ length: 50 }, (_, i) => ({
        ...m,
        id: String(i).padStart(20, "0"),
      })),
    }).milestones,
  ).toHaveLength(50);
  for (const milestones of [
    [m, m],
    Array.from({ length: 51 }, (_, i) => ({
      ...m,
      id: String(i).padStart(20, "0"),
    })),
    [{ ...m, id: "bad" }],
    [{ ...m, phaseId: rid }],
    [{ ...m, requirements: [{ workspaceId: wid, requirementId: "bad" }] }],
    [
      {
        ...m,
        relatedRecords: Array(21).fill({ type: "academicRecord", id: rid }),
      },
    ],
  ])
    expect(() => trackInputSchema.parse({ ...base, milestones })).toThrow();
  expect(() =>
    trackInputSchema.parse({
      ...base,
      startDate: "2026-12-01",
      targetDate: "2026-01-01",
    }),
  ).toThrow();
  expect(() =>
    primaryTrackSchema.parse({ workspaceId: wid, trackId: null }),
  ).toThrow();
  expect(() =>
    trackInputSchema.parse({
      ...base,
      milestones: Array.from({ length: 6 }, (_, i) => ({
        ...m,
        id: String(i).padStart(20, "0"),
        relatedRecords: Array.from({ length: 20 }, (_, j) => ({
          type: "academicRecord",
          id: String(i * 20 + j).padStart(20, "0"),
        })),
      })),
    }),
  ).toThrow();
});
it("denies anonymous/inactive, foreign/missing parent, foreign track and archived parent writes", async () => {
  state.session.mockResolvedValueOnce(null);
  await expect(create()).rejects.toMatchObject({ status: 401 });
  state.profile.mockRejectedValueOnce(Error("inactive"));
  await expect(create()).rejects.toThrow("inactive");
  const track = await create();
  state.store.get(trackPath(track.id))!.ownerUid = "foreign";
  await expect(readAcademicTrack(wid, track.id)).rejects.toMatchObject({
    status: 404,
  });
  state.store.get(trackPath(track.id))!.ownerUid = "owner";
  await expect(readAcademicTrack(other, track.id)).rejects.toMatchObject({
    status: 404,
  });
  state.store.get(workspacePath)!.status = "archived";
  await expect(create()).rejects.toMatchObject({ status: 409 });
  await expect(
    changeAcademicTrack(wid, track.id, {
      action: "archive",
      revision: 1,
      archived: true,
    }),
  ).rejects.toMatchObject({ status: 409 });
  expect((await readAcademicTrack(wid, track.id)).id).toBe(track.id);
});
it("validates same-workspace references and owner metadata while preserving unavailable saved links", async () => {
  const track = await create(),
    fields = editable(track);
  fields.milestones[0].requirements = [
    { workspaceId: other, requirementId: rid },
  ];
  await expect(
    changeAcademicTrack(wid, track.id, { action: "edit", revision: 1, fields }),
  ).rejects.toMatchObject({ status: 404 });
  fields.milestones[0].requirements = [
    { workspaceId: wid, requirementId: rid },
  ];
  await expect(
    changeAcademicTrack(wid, track.id, { action: "edit", revision: 1, fields }),
  ).rejects.toMatchObject({ status: 404 });
  state.store.set(`${workspacePath}/requirements/${rid}`, {
    id: rid,
    ownerUid: "owner",
    workspaceId: wid,
    schemaVersion: 1,
    archived: false,
    tasks: [{ id: mid }],
  });
  fields.milestones[0].tasks = [
    { workspaceId: wid, requirementId: rid, taskId: mid },
  ];
  fields.milestones[0].relatedRecords = [{ type: "academicRecord", id: rid }];
  state.store.set(`users/owner/academicRecords/${rid}`, {
    id: rid,
    ownerUid: "foreign",
    schemaVersion: 1,
    status: "active",
  });
  await expect(
    changeAcademicTrack(wid, track.id, { action: "edit", revision: 1, fields }),
  ).rejects.toMatchObject({ status: 404 });
  state.store.get(`users/owner/academicRecords/${rid}`)!.ownerUid = "owner";
  state.store.get(`users/owner/academicRecords/${rid}`)!.workspaceIds = [wid];
  await changeAcademicTrack(wid, track.id, {
    action: "edit",
    revision: 1,
    fields,
  });
  state.store.delete(`users/owner/academicRecords/${rid}`);
  state.store.get(`${workspacePath}/requirements/${rid}`)!.tasks = [];
  fields.description = "Unrelated edit";
  await changeAcademicTrack(wid, track.id, {
    action: "edit",
    revision: 2,
    fields,
  });
  expect(
    (await readAcademicTrack(wid, track.id)).milestones[0].relatedRecords,
  ).toHaveLength(1);
});
it("selects a single owned primary, allows paused, clears archive atomically, never auto-selects on restore", async () => {
  const track = await create();
  expect(await readPrimaryAcademicTrack()).toEqual({
    target: null,
    track: null,
  });
  await expect(
    selectPrimaryAcademicTrack({ workspaceId: other, trackId: track.id }),
  ).rejects.toMatchObject({ status: 404 });
  await selectPrimaryAcademicTrack({ workspaceId: wid, trackId: track.id });
  expect((await readPrimaryAcademicTrack()).track?.id).toBe(track.id);
  await changeAcademicTrack(wid, track.id, {
    action: "archive",
    revision: 1,
    archived: true,
  });
  expect(state.store.get(preference)).toMatchObject({
    workspaceId: null,
    trackId: null,
  });
  await expect(
    selectPrimaryAcademicTrack({ workspaceId: wid, trackId: track.id }),
  ).rejects.toMatchObject({ status: 409 });
  await expect(
    changeAcademicTrack(wid, track.id, {
      action: "edit",
      revision: 2,
      fields: editable(track),
    }),
  ).rejects.toMatchObject({ status: 409 });
  await changeAcademicTrack(wid, track.id, {
    action: "archive",
    revision: 2,
    archived: false,
  });
  const fields = editable(await readAcademicTrack(wid, track.id));
  fields.status = "paused";
  await changeAcademicTrack(wid, track.id, {
    action: "edit",
    revision: 3,
    fields,
  });
  expect(await readPrimaryAcademicTrack()).toEqual({
    target: null,
    track: null,
  });
  await selectPrimaryAcademicTrack({ workspaceId: wid, trackId: track.id });
  expect((await readPrimaryAcademicTrack()).track?.status).toBe("paused");
  await changeAcademicWorkspace(wid, { status: "archived" });
  expect(state.store.get(preference)).toMatchObject({
    workspaceId: null,
    trackId: null,
  });
});
it("resolves malformed/missing/archived primary targets deterministically to no selection", async () => {
  for (const value of [
    { workspaceId: wid, trackId: rid },
    { workspaceId: "bad", trackId: rid },
    { workspaceId: null, trackId: null },
  ]) {
    state.store.set(preference, value);
    expect(await readPrimaryAcademicTrack()).toEqual({
      target: null,
      track: null,
    });
  }
});
it("detects stale revisions and failed writes without changing content or history", async () => {
  const track = await create(),
    fields = editable(track);
  fields.name = "Writer one";
  await changeAcademicTrack(wid, track.id, {
    action: "edit",
    revision: 1,
    fields,
  });
  await expect(
    changeAcademicTrack(wid, track.id, {
      action: "edit",
      revision: 1,
      fields: { ...fields, name: "Writer two" },
    }),
  ).rejects.toMatchObject({ status: 409 });
  expect(state.store.has(trackPath(track.id) + "/history/3")).toBe(false);
  state.failWrite = true;
  await expect(
    changeAcademicTrack(wid, track.id, {
      action: "edit",
      revision: 2,
      fields: { ...fields, name: "Failed" },
    }),
  ).rejects.toThrow();
  state.failWrite = false;
  expect((await readAcademicTrack(wid, track.id)).name).toBe("Writer one");
  expect(state.store.has(trackPath(track.id) + "/history/3")).toBe(false);
});
it("pages owner track metadata with bounded continuation and archived filtering", async () => {
  const track = await create(),
    data = state.store.get(trackPath(track.id))!;
  state.store.clear();
  state.store.set(workspacePath, {
    id: wid,
    ownerUid: "owner",
    schemaVersion: 1,
    status: "active",
  });
  for (let i = 0; i < 28; i++) {
    const id = String(i).padStart(20, "0");
    state.store.set(trackPath(id), { ...data, id, archived: i === 27 });
  }
  const page = await listAcademicTracks(wid, {});
  expect(page.tracks).toHaveLength(25);
  expect(page.tracks[0]).not.toHaveProperty("milestones");
  expect(page.tracks[0].progress).toMatchObject({
    provenance: "user_reported",
    percent: 0,
    complete: 0,
    total: 5,
  });
  expect(
    (await listAcademicTracks(wid, { cursor: page.nextCursor })).tracks,
  ).toHaveLength(2);
  expect(
    (await listAcademicTracks(wid, { archived: "archived" })).tracks,
  ).toHaveLength(1);
});
it("enforces HTTP origin, strict queries, immutable fields and no-store without leaking provider errors", async () => {
  expect(
    (await POST(request(creation, "https://foreign.test"), context)).status,
  ).toBe(403);
  expect(
    (
      await GET(
        new Request(
          "https://dossierhub.test/api/tracks?archived=all&archived=active",
        ),
        context,
      )
    ).status,
  ).toBe(400);
  expect(
    (
      await GET(
        new Request("https://dossierhub.test/api/tracks?ownerUid=foreign"),
        context,
      )
    ).status,
  ).toBe(400);
  expect(
    (await POST(request({ ...creation, ownerUid: "foreign" }), context)).status,
  ).toBe(400);
  const response = await POST(request(creation), context);
  expect(response.status).toBe(201);
  expect(response.headers.get("cache-control")).toBe("no-store");
  const { id } = await response.json();
  const invalid = await PATCH(
    request({ action: "archive", revision: 1, archived: true, verified: true }),
    { params: Promise.resolve({ workspaceId: wid, trackId: id }) },
  );
  expect(invalid.status).toBe(400);
  for (const [path, value] of state.store)
    if (
      path.startsWith(workspacePath + "/academicTracks/") &&
      !path.includes("/history/")
    )
      value.archived = true;
  state.failWrite = true;
  const failed = await POST(request(creation), context);
  expect(failed.status).toBe(503);
  expect(await failed.text()).not.toContain("private SDK");
});

it("retries competing transactions and rejects the stale writer instead of losing an edit", async () => {
  const track = await create(),
    fields = editable(track);
  const results = await Promise.allSettled([
    changeAcademicTrack(wid, track.id, {
      action: "edit",
      revision: 1,
      fields: { ...fields, name: "First writer" },
    }),
    changeAcademicTrack(wid, track.id, {
      action: "edit",
      revision: 1,
      fields: { ...fields, name: "Second writer" },
    }),
  ]);
  expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
  const failed = results.find(
    (r) => r.status === "rejected",
  ) as PromiseRejectedResult;
  expect(failed.reason).toMatchObject({ status: 409 });
  expect((await readAcademicTrack(wid, track.id)).revision).toBe(2);
  expect(state.store.has(trackPath(track.id) + "/history/3")).toBe(false);
});
it("rejects oversized multibyte tracks without a partial mutation or revision", async () => {
  const track = await create(),
    fields = editable(track);
  fields.milestones = Array.from({ length: 50 }, (_, i) => ({
    ...milestoneFieldsSchema.parse({
      title: "Large milestone",
      description: "界".repeat(1000),
      criteria: "界".repeat(1000),
      decisionNotes: "界".repeat(1000),
    }),
    id: String(i).padStart(20, "0"),
  }));
  fields.description = "界".repeat(5000);
  // More than half a MiB after server metadata, while individual fields remain valid.
  fields.milestones.forEach((m) => {
    m.reviewingBody = "界".repeat(300);
  });
  await expect(
    changeAcademicTrack(wid, track.id, { action: "edit", revision: 1, fields }),
  ).rejects.toMatchObject({ status: 409 });
  expect((await readAcademicTrack(wid, track.id)).revision).toBe(1);
});
it("rejects invented reorder IDs and new links to deleted tasks or archived requirements", async () => {
  const track = await create(),
    fields = editable(track);
  await expect(
    changeAcademicTrack(wid, track.id, {
      action: "milestone-reorder",
      revision: 1,
      milestoneIds: [rid],
    }),
  ).rejects.toMatchObject({ status: 409 });
  state.store.set(`${workspacePath}/requirements/${rid}`, {
    id: rid,
    ownerUid: "owner",
    workspaceId: wid,
    schemaVersion: 1,
    archived: true,
    tasks: [],
  });
  fields.milestones[0].requirements = [
    { workspaceId: wid, requirementId: rid },
  ];
  await expect(
    changeAcademicTrack(wid, track.id, { action: "edit", revision: 1, fields }),
  ).rejects.toMatchObject({ status: 404 });
  state.store.get(`${workspacePath}/requirements/${rid}`)!.archived = false;
  fields.milestones[0].requirements = [];
  fields.milestones[0].tasks = [
    { workspaceId: wid, requirementId: rid, taskId: mid },
  ];
  await expect(
    changeAcademicTrack(wid, track.id, { action: "edit", revision: 1, fields }),
  ).rejects.toMatchObject({ status: 404 });
});

it("returns bounded history metadata and rejects a foreign parent without exposing snapshots", async () => {
  const track = await create();
  for (let revision = 1; revision < 28; revision++)
    await changeAcademicTrack(wid, track.id, {
      action: "edit",
      revision,
      fields: { ...editable(track), name: `Revision ${revision + 1}` },
    });
  const first = await listAcademicTrackHistory(wid, track.id, {});
  expect(first.revisions).toHaveLength(25);
  expect(first.revisions[0].revision).toBe(28);
  expect(first.revisions[0]).not.toHaveProperty("milestones");
  expect(
    (
      await listAcademicTrackHistory(wid, track.id, {
        cursor: first.nextCursor,
      })
    ).revisions.map((r) => r.revision),
  ).toEqual([3, 2, 1]);
  await expect(
    listAcademicTrackHistory(other, track.id, {}),
  ).rejects.toMatchObject({ status: 404 });
});
it("delegates detail links to canonical authorized resolvers and preserves unavailable placeholders", async () => {
  const track = await create(),
    fields = editable(track);
  state.store.set(`${workspacePath}/requirements/${rid}`, {
    id: rid,
    ownerUid: "owner",
    workspaceId: wid,
    schemaVersion: 1,
    archived: false,
    tasks: [{ id: mid }],
  });
  state.store.set(`users/owner/academicRecords/${rid}`, {
    id: rid,
    ownerUid: "owner",
    schemaVersion: 1,
    status: "active",
    workspaceIds: [wid],
  });
  fields.milestones[0].requirements = [
    { workspaceId: wid, requirementId: rid },
  ];
  fields.milestones[0].tasks = [
    { workspaceId: wid, requirementId: rid, taskId: mid },
  ];
  fields.milestones[0].relatedRecords = [{ type: "academicRecord", id: rid }];
  await changeAcademicTrack(wid, track.id, {
    action: "edit",
    revision: 1,
    fields,
  });
  state.readRequirement.mockResolvedValue({
    title: "Canonical requirement",
    status: "fulfilled",
    archived: true,
    tasks: [{ id: mid, title: "Canonical task", status: "complete" }],
  });
  state.resolveReference.mockResolvedValue({
    availability: "available",
    title: "Canonical record",
    category: "publication",
    status: "active",
  });
  const available = await resolveMilestoneReferences(
    wid,
    track.id,
    track.milestones[0].id,
  );
  expect(available.requirements[0]).toMatchObject({
    title: "Canonical requirement",
    archived: true,
  });
  expect(available.tasks[0].title).toBe("Canonical task");
  expect(available.records[0]).toMatchObject({ category: "publication" });
  expect(state.readRequirement).toHaveBeenCalledWith(wid, rid);
  expect(state.resolveReference.mock.calls[0][0]).toEqual({
    type: "academicRecord",
    id: rid,
  });
  expect(state.readRequirement).toHaveBeenCalledTimes(1);
  state.readRequirement.mockRejectedValue(
    new RecordAccessError(404, "Unavailable"),
  );
  state.resolveReference.mockResolvedValue({
    availability: "unavailable",
    title: "Unavailable academic record",
  });
  const unavailable = await resolveMilestoneReferences(
    wid,
    track.id,
    track.milestones[0].id,
  );
  expect(unavailable.requirements[0].availability).toBe("unavailable");
  expect(unavailable.tasks[0].availability).toBe("unavailable");
  state.readRequirement.mockRejectedValue(
    new RecordAccessError(401, "Sign in"),
  );
  await expect(
    resolveMilestoneReferences(wid, track.id, track.milestones[0].id),
  ).rejects.toMatchObject({ status: 401 });
});
it("preserves unrelated preferences and atomically retains primary when workspace archival fails", async () => {
  const track = await create();
  state.store.set("users/owner/preferences/academicWorkspace", {
    workspaceId: wid,
  });
  state.store.set("users/owner/preferences/appearance", { theme: "dark" });
  await selectPrimaryAcademicTrack({ workspaceId: wid, trackId: track.id });
  state.failWrite = true;
  await expect(
    changeAcademicWorkspace(wid, { status: "archived" }),
  ).rejects.toThrow();
  state.failWrite = false;
  expect((await readPrimaryAcademicTrack()).track?.id).toBe(track.id);
  expect(state.store.get("users/owner/preferences/appearance")).toEqual({
    theme: "dark",
  });
  expect(state.store.get("users/owner/preferences/academicWorkspace")).toEqual({
    workspaceId: wid,
  });
  await selectPrimaryAcademicTrack({ workspaceId: null, trackId: null });
  expect(await readPrimaryAcademicTrack()).toEqual({
    target: null,
    track: null,
  });
});

it("creates expanded v2 templates while keeping v1 tracks and their customizations unchanged", async () => {
  const legacy = await create();
  const fields = editable(legacy);
  fields.milestones[0].title = "My retained customization";
  await changeAcademicTrack(wid, legacy.id, {
    action: "edit",
    revision: 1,
    fields,
  });
  await changeAcademicTrack(wid, legacy.id, {
    action: "archive",
    revision: 2,
    archived: true,
  });
  for (const [id, count] of [
    ["phd_completion", 15],
    ["tenure", 18],
    ["academic_promotion", 14],
    ["blank", 0],
  ] as const) {
    const created = await createAcademicTrack(wid, {
      ...creation,
      template: { id, version: 2 },
    });
    const track = await readAcademicTrack(wid, created.id);
    expect(track.template.version).toBe(2);
    expect(track.milestones).toHaveLength(count);
    expect(
      track.milestones.every(
        (m) =>
          m.completionStatus === "not_completed" &&
          m.institutionalStatus === "not_submitted" &&
          m.completionReportedAt === null &&
          m.decisionDate === "",
      ),
    ).toBe(true);
    expect(
      track.milestones.every(
        (m) =>
          track.phases.some((p) => p.id === m.phaseId) &&
          m.title !== track.phases.find((p) => p.id === m.phaseId)?.name,
      ),
    ).toBe(true);
    await changeAcademicTrack(wid, track.id, {
      action: "archive",
      revision: 1,
      archived: true,
    });
  }
  const retained = await readAcademicTrack(wid, legacy.id);
  expect(retained.template.version).toBe(1);
  expect(retained.milestones).toHaveLength(5);
  expect(retained.milestones[0].title).toBe("My retained customization");
});
it("persists complete milestone edits through real request handlers/repositories and independent reloads", async () => {
  const created = await POST(
    request({ ...creation, template: { id: "tenure", version: 2 } }),
    context,
  );
  expect(created.status).toBe(201);
  const { id } = await created.json(),
    detailContext = {
      params: Promise.resolve({ workspaceId: wid, trackId: id }),
    };
  const initial = await readTrackGET(
    new Request("https://dossierhub.test/api/tracks"),
    detailContext,
  );
  const before = await initial.json();
  const milestone = before.milestones[0];
  const fields = milestoneFieldsSchema.parse(
    Object.fromEntries(
      Object.keys(milestoneFieldsSchema.shape).map((key) => [
        key,
        milestone[key],
      ]),
    ),
  );
  Object.assign(fields, {
    description: "Persisted through the authorized repository",
    targetDate: "2027-05-01",
    completionStatus: "completed",
    institutionalStatus: "accepted",
    decisionDate: "2026-11-03",
    reviewingBody: "Graduate committee",
    decisionNotes: "User-reported external decision",
  });
  const saved = await PATCH(
    request({
      action: "milestone-save",
      revision: before.revision,
      milestoneId: milestone.id,
      fields,
    }),
    detailContext,
  );
  expect(saved.status).toBe(200);
  // No React state or response object is reused for either reopened read.
  for (let attempt = 0; attempt < 2; attempt++) {
    const reloaded = await readTrackGET(
        new Request("https://dossierhub.test/api/tracks"),
        detailContext,
      ),
      value = await reloaded.json();
    expect(value.revision).toBe(2);
    expect(value.milestones[0]).toMatchObject({
      ...fields,
      id: milestone.id,
      completionProvenance: "user_reported",
      institutionalProvenance: "user_reported",
    });
    expect(value.milestones[0].completionReportedAt).toBeTruthy();
  }
  expect(state.store.get(trackPath(id) + "/history/2")).toMatchObject({
    actorUid: "owner",
    revision: 2,
  });
});

it("enforces the workspace slot under concurrent creation, paused occupancy and restoration", async () => {
  const outcomes = await Promise.allSettled([
    createAcademicTrack(wid, { ...creation, creationId: "J".repeat(20) }),
    createAcademicTrack(wid, { ...creation, creationId: "K".repeat(20) }),
  ]);
  expect(outcomes.filter((r) => r.status === "fulfilled")).toHaveLength(1);
  const current = await readWorkspaceAcademicTrack(wid);
  expect(current.state).toBe("current");
  const track = current.track!;
  await changeAcademicTrack(wid, track.id, {
    action: "edit",
    revision: 1,
    fields: { ...editable(track), status: "paused" },
  });
  await expect(createAcademicTrack(wid, creation)).rejects.toMatchObject({
    status: 409,
  });
  await changeAcademicTrack(wid, track.id, {
    action: "archive",
    revision: 2,
    archived: true,
  });
  expect((await readWorkspaceAcademicTrack(wid)).state).toBe("none");
  await createAcademicTrack(wid, creation);
  await expect(
    changeAcademicTrack(wid, track.id, {
      action: "archive",
      revision: 3,
      archived: false,
    }),
  ).rejects.toMatchObject({ status: 409 });
  expect((await readAcademicTrack(wid, track.id)).archived).toBe(true);
});
it("reports legacy multi-track conflicts without choosing or changing tracks or preferences", async () => {
  const track = await create();
  state.store.set(trackPath(other), {
    ...state.store.get(trackPath(track.id)),
    id: other,
  });
  state.store.set(preference, { workspaceId: wid, trackId: track.id });
  const before = JSON.stringify([...state.store]);
  expect(await readWorkspaceAcademicTrack(wid)).toEqual({
    state: "conflict",
    track: null,
  });
  expect(JSON.stringify([...state.store])).toBe(before);
  await expect(createAcademicTrack(wid, creation)).rejects.toMatchObject({
    status: 409,
  });
  await changeAcademicTrack(wid, other, {
    action: "archive",
    revision: 1,
    archived: true,
  });
  expect((await readWorkspaceAcademicTrack(wid)).track?.id).toBe(track.id);
  await expect(
    readWorkspaceAcademicTrack("X".repeat(20)),
  ).rejects.toMatchObject({ status: 404 });
});
