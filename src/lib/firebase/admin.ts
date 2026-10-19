import "server-only";
import { AsyncLocalStorage } from "node:async_hooks";
import {
  applicationDefault,
  cert,
  getApps,
  initializeApp,
} from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { getFirestore } from "firebase-admin/firestore";

// Only the trusted CLI opts in. Web requests never select ADC via environment flags.
const maintenanceCredentials = new AsyncLocalStorage<boolean>();
export function withMaintenanceCredentials<T>(run: () => T): T {
  return maintenanceCredentials.run(true, run);
}

export function adminApp() {
  const projectId = process.env.FIREBASE_ADMIN_PROJECT_ID;
  const clientEmail = process.env.FIREBASE_ADMIN_CLIENT_EMAIL;
  const privateKey = process.env.FIREBASE_ADMIN_PRIVATE_KEY;
  const maintenance = maintenanceCredentials.getStore() === true;
  if (!projectId || (!maintenance && (!clientEmail || !privateKey))) {
    throw new Error("Firebase Admin configuration is incomplete");
  }
  if (
    process.env.NODE_ENV === "production" &&
    (projectId !== "dossierhub-6a2e3" ||
      process.env.FIREBASE_AUTH_EMULATOR_HOST ||
      process.env.FIRESTORE_EMULATOR_HOST)
  )
    throw new Error("Production Firebase configuration is invalid");
  const name = maintenance ? "dossierhub-maintenance" : "dossierhub-admin";
  const app =
    getApps().find((app) => app.name === name) ??
    initializeApp(
      {
        projectId,
        credential: maintenance
          ? applicationDefault()
          : cert({
              projectId,
              clientEmail: clientEmail!,
              privateKey: privateKey!.replace(/\\n/g, "\n"),
            }),
      },
      name,
    );
  return app;
}

export function adminServices() {
  const app = adminApp();
  return { auth: getAuth(app), db: getFirestore(app) };
}
