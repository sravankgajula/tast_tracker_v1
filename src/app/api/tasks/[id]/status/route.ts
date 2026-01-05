import { jsonErr, jsonOk, statusEnum } from "../../../_utils";
import { requireUser } from "@/lib/serverAuth";
import { getTask, updateTaskStatus } from "@/lib/firestoreRepo";
import type { NextRequest } from "next/server";

// Mark this route as dynamic
export const dynamic = "force-dynamic";

// Next.js 16 route handler context params are typed as a Promise in generated types.
type Ctx = { params: Promise<{ id: string }> };

export async function POST(req: NextRequest, { params }: Ctx) {
  try {
    const { id } = await params;

    const { email, role, teamId } = await requireUser(req);
    const task: any = await getTask(id);
    if (!task) return jsonErr("Task not found", 404);

    const me = email.toLowerCase();

    // Determine if user is allowed to change status
    let canUpdate = false;
    // CEOs can update any task status
    if (role === "ceo") canUpdate = true;
    // Managers can update tasks in their team
    else if (role === "manager" && task.teamId && teamId && task.teamId === teamId) canUpdate = true;
    // Workers can update status of tasks assigned to them
    else if (role === "worker" && (task.assigneeEmail || "").toLowerCase() === me) canUpdate = true;

    if (!canUpdate) return jsonErr("Not allowed", 403);

    const body = await req.json();
    const parsed = statusEnum.safeParse(body?.status);
    if (!parsed.success) return jsonErr("Invalid status");

    const ok = await updateTaskStatus(id, email, parsed.data as any);
    return jsonOk({ success: ok });
  } catch (e: any) {
    const msg = String(e?.message || e);
    const status = msg.includes("Authorization") || msg.includes("Access denied") ? 401 : 400;
    return jsonErr(msg, status);
  }
}
