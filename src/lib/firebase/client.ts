import { getApp, getApps, initializeApp, type FirebaseApp } from "firebase/app";
import { getAuth, type Auth } from "firebase/auth";
import { getFirestore, type Firestore } from "firebase/firestore";
import { getStorage, type FirebaseStorage } from "firebase/storage";
function config() { const apiKey=process.env.NEXT_PUBLIC_FIREBASE_API_KEY; const authDomain=process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN; const projectId=process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID; const storageBucket=process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET; const appId=process.env.NEXT_PUBLIC_FIREBASE_APP_ID; if (![apiKey,authDomain,projectId,storageBucket,appId].every(Boolean)) throw new Error("Firebase client configuration is incomplete"); return {apiKey:apiKey!,authDomain:authDomain!,projectId:projectId!,storageBucket:storageBucket!,appId:appId!}; }
export function firebaseApp(): FirebaseApp { return getApps().length ? getApp() : initializeApp(config()); }
export function firebaseServices(): {auth:Auth;db:Firestore;storage:FirebaseStorage} { const app=firebaseApp(); return {auth:getAuth(app),db:getFirestore(app),storage:getStorage(app)}; }
