import { jsonErr, jsonOk } from "../_utils";
import { requireUser } from "@/lib/serverAuth";
import { getStats } from "@/lib/firestoreRepo";

export async function GET(req: Request) {
  try {
    await requireUser(req);
    const stats = await getStats();
    return jsonOk({ success: true, stats });
  } catch (e: any) {
    return jsonErr(String(e?.message || e), 401);
  }
}
