import { adminAuth } from "./firebaseAdmin";
import { adminDb } from "./firebaseAdmin";

const USE_EMAIL_WHITELIST = (process.env.USE_EMAIL_WHITELIST || "false").toLowerCase() === "true";
const ALLOWED_EMAILS = (process.env.ALLOWED_EMAILS || "")
  .split(",")
  .map(s => s.trim().toLowerCase())
  .filter(Boolean);

export async function requireUser(req: Request) {
  const authz = req.headers.get("authorization") || "";
  if (!authz.startsWith("Bearer ")) throw new Error("Missing Authorization bearer token");
  const idToken = authz.slice("Bearer ".length).trim();
  const decoded: any = await adminAuth.verifyIdToken(idToken);

  const email = String(decoded.email || "").trim().toLowerCase();
  if (!email) throw new Error("Token has no email");

  if (USE_EMAIL_WHITELIST && !ALLOWED_EMAILS.includes(email)) {
    throw new Error(`Access denied for ${email}`);
  }

  // Look up the user in Firestore; create a default requester if not found.
  const uid = decoded.uid;
  const ref = adminDb.collection("users").doc(uid);
  const snap = await ref.get();
  let role = "requester";
  let teamId: string | undefined = undefined;
  if (!snap.exists) {
    // New user; create with default role 'requester'
    await ref.set({
      userId: uid,
      email,
      role: "requester",
      createdAt: new Date().toISOString(),
    });
  } else {
    const data: any = snap.data() || {};
    role = data.role || "requester";
    teamId = data.teamId;
  }
  return { uid, email, role, teamId };
}
