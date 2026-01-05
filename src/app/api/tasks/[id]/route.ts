import { z } from "zod";
import { jsonErr, jsonOk } from "../../_utils";
import { requireUser } from "@/lib/serverAuth";
import { deleteTask, getTask, updateTaskDetails } from "@/lib/firestoreRepo";
import type { NextRequest } from "next/server";

// Mark this route as dynamic (fine to keep).
export const dynamic = "force-dynamic";

// Next.js 16 route handler context params are typed as a Promise in generated types.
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
    return jsonOk({ success: true, task });
  } catch (e: any) {
    const msg = String(e?.message || e);
    const status = msg.includes("Authorization") || msg.includes("Access denied") ? 401 : 400;
    return jsonErr(msg, status);
  }
}

export async function PUT(req: NextRequest, { params }: Ctx) {
  try {
    const { id } = await params;

    const { email, role, teamId } = await requireUser(req);
    const task: any = await getTask(id);
    if (!task) return jsonErr("Task not found", 404);

    const me = email.toLowerCase();

    // Determine whether this user can edit the task.
    let canEdit = false;
    // CEOs can edit any task
    if (role === "ceo") canEdit = true;
    // Managers can edit tasks in their team
    else if (role === "manager" && task.teamId && teamId && task.teamId === teamId) canEdit = true;
    // Requesters can edit their own tasks
    else if (role === "requester" && (task.requesterEmail || "").toLowerCase() === me) canEdit = true;

    if (!canEdit) return jsonErr("Not allowed", 403);

    const body = await req.json();
    const schema = z.object({
      title: z.string().min(1).optional(),
      description: z.string().optional(),
      assigneeEmail: z.string().email().optional(),
      priority: z.string().optional(),
      dueDate: z.string().optional(),
    });
    const data = schema.parse(body);

    // Use current email to record audit actor
    const ok = await updateTaskDetails(id, email, {
      title: data.title ?? task.title,
      description: data.description ?? task.description,
      assigneeEmail: data.assigneeEmail ?? task.assigneeEmail,
      priority: data.priority ?? task.priority,
      dueDate: data.dueDate ?? task.dueDate,
    });

    return jsonOk({ success: ok });
  } catch (e: any) {
    const msg = String(e?.message || e);
    const status = msg.includes("Authorization") || msg.includes("Access denied") ? 401 : 400;
    return jsonErr(msg, status);
  }
}

export async function DELETE(req: NextRequest, { params }: Ctx) {
  try {
    const { id } = await params;

    const { email, role, teamId } = await requireUser(req);
    const task: any = await getTask(id);
    if (!task) return jsonErr("Task not found", 404);

    const me = email.toLowerCase();
    let canDelete = false;
    // CEOs can delete any task
    if (role === "ceo") canDelete = true;
    // Managers can delete tasks in their team
    else if (role === "manager" && task.teamId && teamId && task.teamId === teamId) canDelete = true;
    // Requesters can delete their own tasks
    else if (role === "requester" && (task.requesterEmail || "").toLowerCase() === me) canDelete = true;

    if (!canDelete) return jsonErr("Not allowed", 403);

    const ok = await deleteTask(id, email);
    return jsonOk({ success: ok });
  } catch (e: any) {
    const msg = String(e?.message || e);
    const status = msg.includes("Authorization") || msg.includes("Access denied") ? 401 : 400;
    return jsonErr(msg, status);
  }
}
