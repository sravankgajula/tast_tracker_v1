import { jsonErr, jsonOk } from "../../../_utils";
import { requireUser } from "@/lib/serverAuth";
import { getTask, listComments, listHistory } from "@/lib/firestoreRepo";
import type { NextRequest } from "next/server";

// Mark this route as dynamic to ensure params are available.
export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

export async function GET(req: NextRequest, { params }: Ctx) {
  try {
    const { id } = await params;

    const { email, role, teamId } = await requireUser(req);
    const task: any = await getTask(id);
    if (!task) return jsonErr("Task not found", 404);

    const me = email.toLowerCase();
    let canView = false;
    if (role === "ceo") canView = true;
    else if (role === "manager" && task.teamId && teamId && task.teamId === teamId) canView = true;
    else if (role === "worker" && (task.assigneeEmail || "").toLowerCase() === me) canView = true;
    else if (role === "requester" && (task.requesterEmail || "").toLowerCase() === me) canView = true;
    else if (Array.isArray(task.watchers) && task.watchers.map((w: string) => w.toLowerCase()).includes(me))
      canView = true;

    if (!canView) return jsonErr("Not allowed", 403);

    const [comments, history] = await Promise.all([listComments(id), listHistory(id)]);

    // Return the caller's role as myRole so the client can adjust UI/permissions.
    return jsonOk({ success: true, task, comments, history, myRole: role });
  } catch (e: any) {
    const msg = String(e?.message || e);
    const status = msg.includes("Authorization") || msg.includes("Access denied") ? 401 : 400;
    return jsonErr(msg, status);
  }
}
