import "server-only";
import { getApps, initializeApp, applicationDefault, getApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { getFirestore } from "firebase-admin/firestore";
export function adminServices() { const app=getApps().length ? getApp() : initializeApp({ credential: applicationDefault() }); return { auth:getAuth(app), db:getFirestore(app) }; }
// IMPORTANT: Admin SDK bypasses Firestore Security Rules. Every handler must authorize resources explicitly.
