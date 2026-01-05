"use client";

import { useEffect, useMemo, useState } from "react";
import type { Comment, History, Status, Task } from "@/lib/types";
import { apiPost, apiPut, apiGet } from "@/lib/clientApi";

function normStatus(s: any): Status {
  const v = String(s || "").trim().toLowerCase().replace(/\s+/g, " ");
  // Normalize various inputs into our canonical Status values.  We accept
  // synonyms and variations (e.g. "inprogress", "in progress") and fall
  // back to Backlog if nothing matches.  Note: this mirrors the server-side
  // normStatus in lib/firestoreRepo.ts.
  if (v === "backlog") return "Backlog";
  if (v === "todo") return "Todo";
  if (v === "inprogress" || v === "in progress") return "In Progress";
  if (v === "blocked") return "Blocked";
  if (v === "inreview" || v === "in review") return "In Review";
  if (v === "done") return "Done";
  if (v === "cancelled" || v === "canceled") return "Cancelled";
  return "Backlog";
}

export function TaskOverlay(props: {
  open: boolean;
  onClose: () => void;
  taskId: string | null;
  currentEmail: string;
  // provide dashboard tasks to quickly prefill
  taskFromList?: Task | null;
  onSaved: () => void;
}) {
  const [task, setTask] = useState<Task | null>(null);
  // Raw comments and history from the server
  const [comments, setComments] = useState<Comment[]>([]);
  const [history, setHistory] = useState<History[]>([]);
  // The role of the current user (ceo/manager/worker/requester) returned from the timeline API
  const [myRole, setMyRole] = useState<string>("");
  const [msg, setMsg] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [assigneeEmail, setAssigneeEmail] = useState("");
  const [priority, setPriority] = useState("Medium");
  const [dueDate, setDueDate] = useState("");
  const [status, setStatus] = useState<Status>("New");
  const [comment, setComment] = useState("");

  // Compute whether the current user is the requester (owner) or the assignee.  This
  // computation does not depend on props.open, so it is always executed on
  // every render.  React hook rules require hooks (like useMemo) to be
  // executed in the same order on every render; therefore we compute role,
  // canEdit and activityItems before any early returns.
  const role = useMemo(() => {
    const me = props.currentEmail.trim().toLowerCase();
    const t = task || props.taskFromList;
    const isOwner = String(t?.requesterEmail || "").trim().toLowerCase() === me;
    const isAssignee = String(t?.assigneeEmail || "").trim().toLowerCase() === me;
    return { isOwner, isAssignee };
  }, [props.currentEmail, task, props.taskFromList]);

  useEffect(() => {
    async function load() {
      if (!props.open || !props.taskId) return;
      setMsg(null);
      try {
        const data = await apiGet(`/api/tasks/${encodeURIComponent(props.taskId)}/timeline`);
        if (!data?.success) throw new Error(data?.message || "Failed");
        setTask(data.task);
        setComments(data.comments || []);
        setHistory(data.history || []);
        setMyRole(data.myRole || "");

        const t: Task = data.task;
        setTitle(t.title || "");
        setDescription(t.description || "");
        setAssigneeEmail(t.assigneeEmail || "");
        setPriority(t.priority || "Medium");
        setDueDate(t.dueDate || "");
        setStatus(normStatus(t.status));
        setComment("");
      } catch (e: any) {
        setMsg({ type: "err", text: e?.message || String(e) });
      }
    }
    load();
  }, [props.open, props.taskId]);

  async function save() {
    if (!props.taskId) return;
    setMsg({ type: "ok", text: "Saving..." });

    try {
      // owner can update task details
      if (role.isOwner) {
        const r = await apiPut(`/api/tasks/${encodeURIComponent(props.taskId)}`, {
          title, description, assigneeEmail, priority, dueDate
        });
        if (!r?.success) throw new Error(r?.message || "Update failed");
      }

      // owner OR assignee can change status
      if ((role.isOwner || role.isAssignee) && task && status !== normStatus(task.status)) {
        const r = await apiPost(`/api/tasks/${encodeURIComponent(props.taskId)}/status`, { status });
        if (!r?.success) throw new Error(r?.message || "Status update failed");
      }

      // owner OR assignee can comment
      if ((role.isOwner || role.isAssignee) && comment.trim()) {
        const r = await apiPost(`/api/tasks/${encodeURIComponent(props.taskId)}/comments`, { comment: comment.trim() });
        if (!r?.success) throw new Error(r?.message || "Comment failed");
      }

      setMsg({ type: "ok", text: "Saved ✅" });
      props.onSaved();
      setTimeout(props.onClose, 400);
    } catch (e: any) {
      setMsg({ type: "err", text: e?.message || String(e) });
    }
  }
  // CEOs and managers can always edit; requesters can edit their own tasks;
  // assignees can update status and comment.  Compute this unconditionally
  // so hook order is consistent across renders.
  const canEdit = useMemo(() => {
    if (myRole === "ceo") return true;
    if (myRole === "manager") return true;
    return role.isOwner || role.isAssignee;
  }, [myRole, role]);

  const readOnly = !canEdit;

  // Build a unified activity list by merging comments and history.  Each
  // entry includes a type field ("comment" or "history"), a unique id,
  // timestamp (converted to Date for sorting), actorEmail, and other
  // relevant fields.  We sort ascending so earliest events appear first.
  const activityItems = useMemo(() => {
    const items: Array<{
      type: string;
      id: string;
      timestamp: Date;
      actor: string;
      comment?: string;
      action?: string;
      oldStatus?: string;
      newStatus?: string;
    }> = [];
    comments.forEach((c) => {
      const ts = new Date((c as any).timestamp as any);
      items.push({
        type: "comment",
        id: c.commentId,
        timestamp: isNaN(ts.getTime()) ? new Date(0) : ts,
        actor: c.authorEmail,
        comment: (c as any).comment || (c as any).body || "",
      });
    });
    history.forEach((h) => {
      const ts = new Date((h as any).timestamp as any);
      items.push({
        type: "history",
        id: h.historyId,
        timestamp: isNaN(ts.getTime()) ? new Date(0) : ts,
        actor: h.actorEmail,
        action: h.action,
        oldStatus: h.oldStatus,
        newStatus: h.newStatus,
        comment: h.comment,
      });
    });
    items.sort((a, b) => a.timestamp.getTime() - b.timestamp.getTime());
    return items;
  }, [comments, history]);

  // If the overlay is not open, return null after we've executed all hooks above.
  if (!props.open) return null;

  return (
    <div className="overlay">
      <div className="overlayBar">
        <div style={{display:"flex", gap:10, alignItems:"center", flexWrap:"wrap"}}>
          <div style={{fontWeight:900}}>✏️ Edit Task</div>
          <span className="pill">{role.isOwner ? "Owner" : role.isAssignee ? "Assignee" : "Read only"}</span>
        </div>
        <div className="row">
          <button className="btn" onClick={props.onClose}>Close</button>
          <button className="btn btnSuccess" onClick={save} disabled={readOnly}>Save</button>
        </div>
      </div>

      <div className="overlayBody">
        {msg ? <div className={msg.type==="ok" ? "noticeOk" : "noticeErr"}>{msg.text}</div> : null}

        <div className="card">
          <div className="muted">Task ID</div>
          <input className="input" value={props.taskId || ""} disabled />
          <hr />
          <div className="muted">Title</div>
          <input className="input" value={title} onChange={(e)=>setTitle(e.target.value)} disabled={!role.isOwner} />
          <div style={{marginTop:10}} className="muted">Description</div>
          <textarea className="textarea" rows={4} value={description} onChange={(e)=>setDescription(e.target.value)} disabled={!role.isOwner} />

          <div className="row" style={{marginTop:10}}>
            <div style={{flex:1}}>
              <div className="muted">Assignee</div>
              <input className="input" value={assigneeEmail} onChange={(e)=>setAssigneeEmail(e.target.value)} disabled={!role.isOwner} />
            </div>
            <div style={{flex:1}}>
              <div className="muted">Priority</div>
              <select className="select" value={priority} onChange={(e)=>setPriority(e.target.value)} disabled={!role.isOwner}>
                <option>High</option><option>Medium</option><option>Low</option>
              </select>
            </div>
          </div>

          <div className="row" style={{marginTop:10}}>
            <div style={{flex:1}}>
              <div className="muted">Due Date</div>
              <input className="input" type="date" value={dueDate} onChange={(e)=>setDueDate(e.target.value)} disabled={!role.isOwner} />
            </div>
            <div style={{flex:1}}>
              <div className="muted">Status</div>
              <select
                className="select"
                value={status}
                onChange={(e) => setStatus(normStatus(e.target.value))}
                disabled={!(role.isOwner || role.isAssignee)}
              >
                <option>Backlog</option>
                <option>Todo</option>
                <option>In Progress</option>
                <option>Blocked</option>
                <option>In Review</option>
                <option>Done</option>
                <option>Cancelled</option>
              </select>
            </div>
          </div>

          <div style={{marginTop:10}} className="muted">Comment (optional)</div>
          <input className="input" value={comment} onChange={(e)=>setComment(e.target.value)} disabled={!(role.isOwner || role.isAssignee)} />
          <div className="muted" style={{marginTop:10}}>
            {role.isOwner ? "Owner: edit anything, change status, add comment." :
             role.isAssignee ? "Assignee: change status + add comment." :
             "Read-only for you."}
          </div>
        </div>

        <div className="card" style={{marginTop:14}}>
          <div style={{fontWeight:900}}>Activity</div>
          <div style={{marginTop:10}}>
            {activityItems.length ? activityItems.map(item => (
              <div key={item.id} style={{padding:"10px 0", borderTop:"1px solid #e5e7eb"}}>
                <div style={{fontWeight:800}}>
                  {item.type === "comment" ? (
                    <>
                      <span>{item.actor}</span>
                      {": "}{item.comment}
                    </>
                  ) : (
                    <>
                      <span>{item.action}</span>
                      {item.oldStatus && item.newStatus ? `: ${item.oldStatus} → ${item.newStatus}` : ""}
                      {item.comment ? ` — ${item.comment}` : ""}
                    </>
                  )}
                </div>
                <div className="muted" style={{marginTop:4}}>
                  {item.timestamp.toLocaleString()} · {item.actor}
                </div>
              </div>
            )) : <div className="muted" style={{marginTop:8}}>No activity yet</div>}
          </div>
        </div>
      </div>
    </div>
  );
}
