import { cert, getApps, initializeApp, applicationDefault } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { getFirestore } from "firebase-admin/firestore";

function init() {
  if (getApps().length) return;

  // Preferred local-dev: env vars (portable)
  const projectId = process.env.FIREBASE_PROJECT_ID;
  const clientEmail = process.env.FIREBASE_CLIENT_EMAIL;
  const privateKeyRaw = process.env.FIREBASE_PRIVATE_KEY;

  if (projectId && clientEmail && privateKeyRaw) {
    const privateKey = privateKeyRaw.replace(/\\n/g, "\n");
    initializeApp({
      credential: cert({ projectId, clientEmail, privateKey }),
    });
    return;
  }

  // Fallback: GOOGLE_APPLICATION_CREDENTIALS JSON path (also local-dev friendly)
  // This uses ADC, but works if GOOGLE_APPLICATION_CREDENTIALS is set.
  initializeApp({
    credential: applicationDefault(),
  });
}

init();

export const adminAuth = getAuth();
export const adminDb = getFirestore();
