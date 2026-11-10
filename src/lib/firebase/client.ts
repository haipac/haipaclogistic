"use client";

import { getApp, getApps, initializeApp, type FirebaseApp } from "firebase/app";
import { connectAuthEmulator, getAuth, type Auth } from "firebase/auth";

const clientConfig = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
  storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
  measurementId: process.env.NEXT_PUBLIC_FIREBASE_MEASUREMENT_ID,
};

export function isFirebaseClientConfigured() {
  return Boolean(
    clientConfig.apiKey &&
      clientConfig.authDomain === "haipac-7e19d.firebaseapp.com" &&
      clientConfig.projectId === "haipac-7e19d" &&
      clientConfig.storageBucket === "haipac-7e19d.firebasestorage.app" &&
      clientConfig.messagingSenderId &&
      clientConfig.appId,
  );
}

export function getFirebaseClient(): { app: FirebaseApp; auth: Auth } {
  if (!isFirebaseClientConfigured()) {
    throw new Error("FIREBASE_CLIENT_CONFIG_MISSING");
  }

  const app = getApps().some((candidate) => candidate.name === "haipac")
    ? getApp("haipac")
    : initializeApp(clientConfig, "haipac");
  const auth = getAuth(app);
  const emulatorHost = process.env.NEXT_PUBLIC_FIREBASE_AUTH_EMULATOR_HOST;
  if (emulatorHost && process.env.NODE_ENV !== "production" && !auth.emulatorConfig) {
    connectAuthEmulator(auth, `http://${emulatorHost}`, { disableWarnings: true });
  }

  return { app, auth };
}
