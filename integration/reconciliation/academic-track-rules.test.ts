import { readFile } from "node:fs/promises";
import { afterAll, beforeAll, expect, it } from "vitest";
import {
  initializeTestEnvironment,
  assertFails,
  type RulesTestEnvironment,
} from "@firebase/rules-unit-testing";
import { doc, getDoc, setDoc } from "firebase/firestore";
import { emulatorTarget } from "./isolation";

/** Uses the existing credential-free demo-project runner and socket fence. */
let environment: RulesTestEnvironment;
const path =
  "users/track-rules-owner/academicWorkspaces/AAAAAAAAAAAAAAAAAAAA/academicTracks/TTTTTTTTTTTTTTTTTTTT";
beforeAll(async () => {
  // Explicit endpoints only: rules-unit-testing otherwise discovers the CLI hub,
  // which intentionally remains outside this suite's two-endpoint socket fence.
  const hub = process.env.FIREBASE_EMULATOR_HUB;
  delete process.env.FIREBASE_EMULATOR_HUB;
  try {
    environment = await initializeTestEnvironment({
      projectId: emulatorTarget.project,
      firestore: {
        host: "127.0.0.1",
        port: 18080,
        rules: await readFile("firebase/firestore.rules", "utf8"),
      },
    });
  } finally {
    if (hub === undefined) delete process.env.FIREBASE_EMULATOR_HUB;
    else process.env.FIREBASE_EMULATOR_HUB = hub;
  }
  await environment.withSecurityRulesDisabled(async (context) => {
    await setDoc(doc(context.firestore(), path), {
      ownerUid: "track-rules-owner",
      name: "Isolated rule fixture",
    });
  });
});
afterAll(async () => {
  await environment?.cleanup();
});
it("denies direct track reads/writes for anonymous, owner and another authenticated user", async () => {
  for (const context of [
    environment.unauthenticatedContext(),
    environment.authenticatedContext("track-rules-owner"),
    environment.authenticatedContext("track-rules-foreign"),
  ]) {
    const target = doc(context.firestore(), path);
    await assertFails(getDoc(target));
    await assertFails(setDoc(target, { name: "Not authorized" }));
    await assertFails(
      setDoc(target, {
        verified: true,
        institutionalProvenance: "institution_authorized",
      }),
    );
  }
});
it("denies direct primary-preference writes even to the authenticated owner's path", async () => {
  const db = environment.authenticatedContext("track-rules-owner").firestore();
  await assertFails(
    setDoc(doc(db, "users/track-rules-owner/preferences/academicTrack"), {
      workspaceId: "AAAAAAAAAAAAAAAAAAAA",
      trackId: "TTTTTTTTTTTTTTTTTTTT",
    }),
  );
  expect(environment.projectId).toBe(emulatorTarget.project);
});
