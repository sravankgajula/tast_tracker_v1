import { z } from "zod";
import { jsonErr, jsonOk } from "../_utils";
import { requireUser } from "@/lib/serverAuth";
import { createTask, listTasks } from "@/lib/firestoreRepo";

export async function GET(req: Request) {
  try {
    const { email, role, teamId } = await requireUser(req);
    const tasks = await listTasks();
    // Filter tasks based on role
    const me = email.toLowerCase();
    const filtered = tasks.filter((t: any) => {
      if (role === "ceo") return true;
      if (role === "manager") {
        return t.teamId && teamId && t.teamId === teamId;
      }
      if (role === "worker") {
        return (t.assigneeEmail || "").toLowerCase() === me;
      }
      // requester
      return (t.requesterEmail || "").toLowerCase() === me;
    });
    return jsonOk({ success: true, tasks: filtered });
  } catch (e: any) {
    const msg = String(e?.message || e);
    const status = msg.includes("Authorization") || msg.includes("Access denied") ? 401 : 400;
    return jsonErr(msg, status);
  }
}

export async function POST(req: Request) {
  try {
    const { email, role } = await requireUser(req);
    // Only requesters and managers can create tasks
    if (!(role === "requester" || role === "manager")) {
      return jsonErr("Not allowed", 403);
    }
    const body = await req.json();

    const schema = z.object({
      title: z.string().min(1),
      description: z.string().optional(),
      assigneeEmail: z.string().email().optional().default(""),
      priority: z.string().optional(),
      dueDate: z.string().optional(),
      watchers: z.array(z.string()).optional(),
      tags: z.array(z.string()).optional(),
    });
    const data = schema.parse(body);
    const taskId = await createTask({
      ...data,
      requesterEmail: email,
    });
    return jsonOk({ success: true, taskId });
  } catch (e: any) {
    const msg = String(e?.message || e);
    const status = msg.includes("Authorization") || msg.includes("Access denied") ? 401 : 400;
    return jsonErr(msg, status);
  }
}
