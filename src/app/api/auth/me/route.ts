import { jsonErr, jsonOk } from "../../_utils";
import { requireUser } from "@/lib/serverAuth";

// Provide an endpoint to return information about the currently signed in user.
// This allows the client to fetch the caller's role and teamId without
// duplicating logic on the front-end. It uses requireUser() which will
// verify the Firebase ID token, look up the user in Firestore, and attach
// role/team information. If the token is missing or invalid this returns
// a 401 error.

export async function GET(req: Request) {
  try {
    const { uid, email, role, teamId } = await requireUser(req);
    return jsonOk({ success: true, userId: uid, email, role, teamId });
  } catch (e: any) {
    const msg = String(e?.message || e);
    const status = msg.includes("Authorization") || msg.includes("Access denied") ? 401 : 400;
    return jsonErr(msg, status);
  }
}