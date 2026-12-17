import { getApps, initializeApp, type FirebaseApp } from "firebase/app";
import {
  getAuth,
  initializeAuth,
  inMemoryPersistence,
  browserPopupRedirectResolver,
  type Auth,
} from "firebase/auth";
import { getFirestore, type Firestore } from "firebase/firestore";
import { getStorage, type FirebaseStorage } from "firebase/storage";

export class FirebaseConfigurationError extends Error {}
function config() {
  // Explicit accesses let Next.js inline public build-time values.
  const apiKey = process.env.NEXT_PUBLIC_FIREBASE_API_KEY;
  const authDomain = process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN;
  const projectId = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID;
  const storageBucket = process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET;
  const appId = process.env.NEXT_PUBLIC_FIREBASE_APP_ID;
  if (!apiKey || !authDomain || !projectId || !storageBucket || !appId) {
    throw new FirebaseConfigurationError(
      "Sign-in is not configured for this environment. Please contact the administrator.",
    );
  }
  if (
    process.env.NODE_ENV === "production" &&
    projectId !== "dossierhub-6a2e3"
  ) {
    throw new FirebaseConfigurationError(
      "Sign-in configuration does not match DossierHub.",
    );
  }
  return { apiKey, authDomain, projectId, storageBucket, appId };
}
export function firebaseApp(): FirebaseApp {
  const configuration = config();
  return (
    getApps().find((app) => app.name === "dossierhub-client") ??
    initializeApp(configuration, "dossierhub-client")
  );
}
export function firebaseServices(): {
  auth: Auth;
  db: Firestore;
  storage: FirebaseStorage;
} {
  const app = firebaseApp();
  return {
    auth: getAuth(app),
    db: getFirestore(app),
    storage: getStorage(app),
  };
}

// Keep desktop/popup authentication on the original Firebase domain.
export function redirectAuth() {
  const name = "dossierhub-mobile";
  const app =
    getApps().find((candidate) => candidate.name === name) ??
    initializeApp({ ...config(), authDomain: window.location.hostname }, name);
  return initializeAuth(app, {
    persistence: inMemoryPersistence,
    popupRedirectResolver: browserPopupRedirectResolver,
  });
}
