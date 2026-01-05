import { z } from "zod";
import { jsonErr, jsonOk } from "../../../_utils";
import { requireUser } from "@/lib/serverAuth";
import { addComment, getTask } from "@/lib/firestoreRepo";
import type { NextRequest } from "next/server";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

export async function POST(req: NextRequest, { params }: Ctx) {
  try {
    const { id } = await params;

    const { email, role, teamId } = await requireUser(req);
    const task: any = await getTask(id);
    if (!task) return jsonErr("Task not found", 404);

    const me = email.toLowerCase();

    // Determine if this user can comment on the task.
    let canComment = false;
    if (role === "ceo") canComment = true;
    else if (role === "manager" && task.teamId && teamId && task.teamId === teamId) canComment = true;
    else if (role === "worker" && (task.assigneeEmail || "").toLowerCase() === me) canComment = true;
    else if (role === "requester" && (task.requesterEmail || "").toLowerCase() === me) canComment = true;
    else if (Array.isArray(task.watchers) && task.watchers.map((w: string) => w.toLowerCase()).includes(me))
      canComment = true;

    if (!canComment) return jsonErr("Not allowed", 403);

    const body = await req.json();
    const schema = z.object({ comment: z.string().min(1) });
    const data = schema.parse(body);

    await addComment(id, email, data.comment);
    return jsonOk({ success: true });
  } catch (e: any) {
    const msg = String(e?.message || e);
    const status = msg.includes("Authorization") || msg.includes("Access denied") ? 401 : 400;
    return jsonErr(msg, status);
  }
}
