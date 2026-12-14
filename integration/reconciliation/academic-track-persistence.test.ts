import { afterAll, beforeAll, expect, it, vi } from "vitest";
import { deleteApp } from "firebase-admin/app";
import { FieldValue } from "firebase-admin/firestore";
import { adminApp, adminServices } from "./admin";
import { createAcademicWorkspace } from "@/lib/data/academic-workspaces";
import { POST } from "@/app/api/academic-workspaces/[workspaceId]/tracks/route";
import {
  GET,
  PATCH,
} from "@/app/api/academic-workspaces/[workspaceId]/tracks/[trackId]/route";
import { milestoneFieldsSchema } from "@/schemas/academic-track";
vi.mock("@/lib/auth/session", () => ({
  currentSession: async () => ({ uid: "track-persistence-fixture" }),
}));
beforeAll(async () => {
  await adminServices().db.doc("users/track-persistence-fixture").set({
    uid: "track-persistence-fixture",
    accountStatus: "active",
    displayName: "Isolated fixture",
    createdAt: FieldValue.serverTimestamp(),
  });
});
afterAll(async () => {
  await deleteApp(adminApp());
});
const request = (body: unknown) =>
  new Request("https://dossierhub.test/api/tracks", {
    method: "POST",
    headers: {
      origin: "https://dossierhub.test",
      "content-type": "application/json",
    },
    body: JSON.stringify(body),
  });
it("saves and reloads an existing template milestone using actual Firestore SDK transactions and real application handlers", async () => {
  const { id: workspaceId } = await createAcademicWorkspace({
    name: "Emulator-only track workspace",
    type: "tenure",
  });
  const created = await POST(
    request({
      template: { id: "tenure", version: 2 },
      fields: { name: "Emulator-only tenure track", type: "tenure" },
    }),
    { params: Promise.resolve({ workspaceId }) },
  );
  expect(created.status).toBe(201);
  const { id: trackId } = await created.json(),
    context = { params: Promise.resolve({ workspaceId, trackId }) };
  const first = await GET(
    new Request("https://dossierhub.test/api/tracks"),
    context,
  );
  expect(first.status).toBe(200);
  const track = await first.json();
  expect(track.milestones).toHaveLength(18);
  const original = track.milestones[0],
    fields = milestoneFieldsSchema.parse(
      Object.fromEntries(
        Object.keys(milestoneFieldsSchema.shape).map((key) => [
          key,
          original[key],
        ]),
      ),
    );
  Object.assign(fields, {
    description: "An actual isolated SDK persistence check",
    targetDate: "2027-05-01",
    completionStatus: "completed",
    institutionalStatus: "accepted",
    decisionDate: "2026-11-03",
    reviewingBody: "Test-only external review",
    decisionNotes: "User reported; not authoritative verification",
  });
  const saved = await PATCH(
    request({
      action: "milestone-save",
      revision: track.revision,
      milestoneId: original.id,
      fields,
    }),
    context,
  );
  expect(saved.status).toBe(200);
  const reopened = await GET(
    new Request("https://dossierhub.test/api/tracks"),
    context,
  );
  expect(reopened.status).toBe(200);
  const persisted = await reopened.json();
  expect(persisted.revision).toBe(2);
  expect(persisted.milestones[0]).toMatchObject({
    ...fields,
    id: original.id,
    completionProvenance: "user_reported",
    institutionalProvenance: "user_reported",
  });
  expect(
    (
      await adminServices()
        .db.doc(
          `users/track-persistence-fixture/academicWorkspaces/${workspaceId}/academicTracks/${trackId}/history/2`,
        )
        .get()
    ).data()?.actorUid,
  ).toBe("track-persistence-fixture");
  expect(
    (
      await PATCH(
        request({
          action: "milestone-save",
          revision: 1,
          milestoneId: original.id,
          fields,
        }),
        context,
      )
    ).status,
  ).toBe(409);
});
