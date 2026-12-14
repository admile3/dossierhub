// Test-only adapter: real Firebase SDKs, no replacement lifecycle/cleanup logic.
import { applicationDefault, initializeApp } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";
import { assertEmulatorEnvironment, emulatorTarget } from "./isolation";
assertEmulatorEnvironment(process.env);
// Both SDKs bypass remote token acquisition for explicit emulator endpoints.
// If that changes, the socket fence fails instead of falling back to real ADC.
const app = initializeApp(
  { projectId: emulatorTarget.project, credential: applicationDefault() },
  "reconciliation-emulator-only",
);
export function adminApp() {
  assertEmulatorEnvironment(process.env);
  return app;
}
export function adminServices() {
  return { db: getFirestore(adminApp()) };
}
