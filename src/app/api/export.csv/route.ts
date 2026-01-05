import { requireUser } from "@/lib/serverAuth";
import { listTasks, toCsv } from "@/lib/firestoreRepo";

export async function GET(req: Request) {
  await requireUser(req);
  const tasks = await listTasks();
  const csv = toCsv(tasks);

  return new Response(csv, {
    status: 200,
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": `attachment; filename="tasks_${Date.now()}.csv"`
    }
  });
}
