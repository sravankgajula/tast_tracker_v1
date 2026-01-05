import { adminDb } from "./firebaseAdmin";
import type { Comment, History, Priority, Status, Task } from "./types";

// -----------------------------------------------------------------------------
// Notification support
//
// We use a Firestore collection called `notifications` as an outbox for
// pending email notifications.  A separate worker or Cloud Function can
// observe this collection and deliver emails.  Each document records the
// recipient, subject, body, type, and idempotency key (to avoid duplicates).

// Generate unique identifiers for various entities.  These helpers use
// timestamp-based randomness; in a real system you might use UUIDs.

function nowStr() {
  return new Date().toLocaleString("en-US", { timeZone: "America/Los_Angeles" });
}

export function normStatus(s: any): Status {
  const v = String(s || "").trim().toLowerCase().replace(/\s+/g, " ");
  if (v === "inreview" || v === "in review") return "In Review";
  if (v === "done") return "Done";
  // Support synonyms for statuses defined in our model
  if (v === "backlog") return "Backlog";
  if (v === "todo") return "Todo";
  if (v === "inprogress" || v === "in progress") return "In Progress";
  if (v === "blocked") return "Blocked";
  if (v === "cancelled" || v === "canceled") return "Cancelled";
  return "Backlog";
}

export function normPriority(p: any): Priority {
  const v = String(p || "").trim().toLowerCase();
  if (v === "high") return "High";
  if (v === "low") return "Low";
  return "Medium";
}

function generateTaskId() {
  return `TASK-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
}
function generateCommentId() {
  return `COMMENT-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
}
function generateHistoryId() {
  return `HIST-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
}

function generateNotifId() {
  return `NOTIF-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
}

const tasksCol = adminDb.collection("tasks");
const commentsCol = adminDb.collection("comments");
const historyCol = adminDb.collection("history");

// Outbox collection for queued email notifications.  Each document represents a
// pending email to a user (e.g. assignee, requester, watcher).  A separate
// worker or Cloud Function can watch this collection and deliver emails.
const notificationsCol = adminDb.collection("notifications");

/**
 * Queue a notification for later email delivery.  This helper writes a new
 * document into the `notifications` collection.  It does not send email
 * directly but allows a separate process to pick up and send emails.  The
 * idempotencyKey can be used by that process to avoid duplicate sends.
 */
export async function queueNotification(params: {
  userEmail: string;
  type: string;
  subject: string;
  body: string;
  idempotencyKey?: string;
}) {
  const notifId = generateNotifId();
  const now = nowStr();
  const doc: any = {
    notifId,
    userEmail: params.userEmail,
    type: params.type,
    subject: params.subject,
    body: params.body,
    idempotencyKey: params.idempotencyKey || `${params.type}:${params.userEmail}:${Date.now()}`,
    sent: false,
    attempts: 0,
    createdAt: now,
    updatedAt: now,
  };
  await notificationsCol.doc(notifId).set(doc);
}

export async function listTasks(): Promise<Task[]> {
  const snap = await tasksCol.orderBy("createdAtMs", "desc").get();
  return snap.docs.map(d => d.data() as Task);
}

export async function getTask(taskId: string): Promise<Task | null> {
  const doc = await tasksCol.doc(taskId).get();
  return doc.exists ? (doc.data() as Task) : null;
}

export async function listComments(taskId: string): Promise<Comment[]> {
  const snap = await commentsCol.where("taskId", "==", taskId).orderBy("timestampMs", "asc").get();
  return snap.docs.map(d => d.data() as Comment);
}

export async function listHistory(taskId: string): Promise<History[]> {
  const snap = await historyCol.where("taskId", "==", taskId).orderBy("timestampMs", "asc").get();
  return snap.docs.map(d => d.data() as History);
}

export async function addHistory(params: Omit<History, "timestamp" | "historyId"> & { timestampMs?: number }) {
  const historyId = generateHistoryId();
  const timestampMs = params.timestampMs ?? Date.now();
  const h: any = {
    historyId,
    taskId: params.taskId,
    action: params.action,
    oldStatus: params.oldStatus || "",
    newStatus: params.newStatus || "",
    actorEmail: params.actorEmail,
    comment: params.comment || "",
    timestamp: nowStr(),
    timestampMs
  };
  await historyCol.doc(historyId).set(h);
}

export async function createTask(input: {
  title: string;
  description?: string;
  assigneeEmail: string;
  priority?: string;
  dueDate?: string;
  requesterEmail: string;
  watchers?: string[];
  tags?: string[];
}): Promise<string> {
  const taskId = generateTaskId();
  const now = nowStr();
  const createdAtMs = Date.now();

  const task: any = {
    taskId,
    title: input.title || "",
    description: input.description || "",
    requesterEmail: input.requesterEmail,
    assigneeEmail: input.assigneeEmail,
    status: "Backlog",
    priority: normPriority(input.priority),
    createdAt: now,
    createdAtMs,
    dueDate: input.dueDate || "",
    lastUpdatedAt: now,
    lastUpdatedAtMs: createdAtMs,
    // If watchers are provided, use them; otherwise default to the requester so
    // they will receive comment/status notifications on their own tasks.
    watchers: Array.isArray(input.watchers) && input.watchers.length
      ? input.watchers
      : [input.requesterEmail],
    tags: Array.isArray(input.tags) ? input.tags : [],
    archived: false,
  };

  await tasksCol.doc(taskId).set(task);
  await addHistory({
    taskId,
    action: "Created",
    oldStatus: "",
    newStatus: "Backlog",
    actorEmail: input.requesterEmail,
    comment: "",
  });

  // Queue a notification to the assignee if one was provided.  Notify the
  // assignee that a new task has been assigned to them.  This ensures
  // assignees receive an email when a task is created.  Use a simple
  // idempotency key based on taskId and assignee.
  if (input.assigneeEmail) {
    await queueNotification({
      userEmail: input.assigneeEmail,
      type: "assigned",
      subject: `You have been assigned to a new task (${taskId})`,
      body: `A new task "${input.title}" has been created and assigned to you.`,
      idempotencyKey: `assigned:${taskId}:${input.assigneeEmail}`,
    });
  }

  return taskId;
}

export async function updateTaskDetails(taskId: string, actorEmail: string, patch: {
  title: string;
  description: string;
  assigneeEmail: string;
  priority: string;
  dueDate: string;
}): Promise<boolean> {
  const task = await getTask(taskId);
  if (!task) return false;

  const now = nowStr();
  const lastUpdatedAtMs = Date.now();

  await tasksCol.doc(taskId).update({
    title: patch.title ?? task.title,
    description: patch.description ?? task.description,
    assigneeEmail: patch.assigneeEmail ?? task.assigneeEmail,
    priority: normPriority(patch.priority ?? task.priority),
    dueDate: patch.dueDate ?? task.dueDate,
    lastUpdatedAt: now,
    lastUpdatedAtMs
  });

  await addHistory({
    taskId,
    action: "Updated",
    oldStatus: "",
    newStatus: "",
    actorEmail,
    comment: "Task details updated",
    timestampMs: lastUpdatedAtMs
  });

  return true;
}

export async function updateTaskStatus(taskId: string, actorEmail: string, status: Status): Promise<boolean> {
  const task = await getTask(taskId);
  if (!task) return false;

  const now = nowStr();
  const lastUpdatedAtMs = Date.now();
  const newStatus = normStatus(status);

  await tasksCol.doc(taskId).update({
    status: newStatus,
    lastUpdatedAt: now,
    lastUpdatedAtMs
  });

  await addHistory({
    taskId,
    action: "StatusChanged",
    oldStatus: task.status,
    newStatus,
    actorEmail,
    comment: "",
    timestampMs: lastUpdatedAtMs
  });

  // Queue notifications about the status change.  Notify requester, assignee,
  // and all watchers.  Use idempotency keys to prevent duplicate emails if
  // this function is retried.  Provide a descriptive subject and body.
  try {
    const recipients: string[] = [];
    if (task.requesterEmail) recipients.push(task.requesterEmail);
    if (task.assigneeEmail) recipients.push(task.assigneeEmail);
    if (Array.isArray(task.watchers)) recipients.push(...task.watchers);
    const uniqueRecipients = Array.from(new Set(recipients.filter(Boolean)));
    await Promise.all(
      uniqueRecipients.map((userEmail) =>
        queueNotification({
          userEmail,
          type: "status_changed",
          subject: `Task ${taskId} status changed to ${newStatus}`,
          body: `The task "${task.title}" has been updated to status ${newStatus}.`,
          idempotencyKey: `status:${taskId}:${newStatus}:${userEmail}`,
        })
      )
    );
  } catch (err) {
    // Ignore notification errors so that the main task status update still succeeds
    console.error(err);
  }

  return true;
}

export async function deleteTask(taskId: string, actorEmail: string): Promise<boolean> {
  const task = await getTask(taskId);
  if (!task) return false;

  await tasksCol.doc(taskId).delete();
  await addHistory({
    taskId,
    action: "Deleted",
    oldStatus: "",
    newStatus: "",
    actorEmail,
    comment: "Task deleted"
  });
  return true;
}

export async function addComment(taskId: string, actorEmail: string, comment: string) {
  const commentId = generateCommentId();
  const timestampMs = Date.now();
  const c: any = {
    commentId,
    taskId,
    authorEmail: actorEmail,
    comment,
    timestamp: nowStr(),
    timestampMs
  };
  await commentsCol.doc(commentId).set(c);

  await addHistory({
    taskId,
    action: "CommentAdded",
    oldStatus: "",
    newStatus: "",
    actorEmail,
    comment,
    timestampMs
  });

  // Notify requester, assignee and all watchers when a new comment is added.
  // Use idempotency to avoid sending multiple emails for the same comment.
  try {
    const task = await getTask(taskId);
    if (task) {
      const recipients: string[] = [];
      if (task.requesterEmail) recipients.push(task.requesterEmail);
      if (task.assigneeEmail) recipients.push(task.assigneeEmail);
      if (Array.isArray(task.watchers)) recipients.push(...task.watchers);
      const uniqueRecipients = Array.from(new Set(recipients.filter(Boolean)));
      await Promise.all(
        uniqueRecipients.map((userEmail) =>
          queueNotification({
            userEmail,
            type: "comment_added",
            subject: `New comment on task ${taskId}`,
            body: `A new comment has been added to the task "${task.title}":\n\n${comment}`,
            idempotencyKey: `comment:${taskId}:${userEmail}`,
          })
        )
      );
    }
  } catch (err) {
    console.error(err);
  }
}

export async function getStats() {
  const tasks = await listTasks();
  const byStatus: Record<string, number> = {
    Backlog: 0,
    Todo: 0,
    "In Progress": 0,
    Blocked: 0,
    "In Review": 0,
    Done: 0,
    Cancelled: 0,
  };
  const byPriority: Record<string, number> = { "High": 0, "Medium": 0, "Low": 0 };
  let overdue = 0;

  const today = new Date();
  today.setHours(0,0,0,0);

  for (const t of tasks) {
    byStatus[t.status] = (byStatus[t.status] || 0) + 1;
    byPriority[t.priority] = (byPriority[t.priority] || 0) + 1;

    if (t.dueDate) {
      const due = new Date(t.dueDate);
      if (!Number.isNaN(due.getTime())) {
        due.setHours(0,0,0,0);
        // Count as overdue if the task's due date is in the past and it's not completed or cancelled
        if (due < today && t.status !== "Done" && t.status !== "Cancelled") overdue++;
      }
    }
  }

  return { total: tasks.length, byStatus, byPriority, overdue };
}

export function toCsv(tasks: Task[]) {
  const header = "Task ID,Title,Description,Requester,Assignee,Status,Priority,Created,Due Date,Updated\n";
  const lines = tasks.map(t =>
    `"${t.taskId}","${(t.title||"").replace(/"/g,'""')}","${(t.description||"").replace(/"/g,'""')}","${t.requesterEmail}","${t.assigneeEmail}","${t.status}","${t.priority}","${t.createdAt}","${t.dueDate}","${t.lastUpdatedAt}"`
  );
  return header + lines.join("\n") + "\n";
}
