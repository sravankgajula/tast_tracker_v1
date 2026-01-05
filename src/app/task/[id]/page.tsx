"use client";

import { useEffect, useMemo, useState } from "react";
import { AuthGate, LoginModal, logout } from "@/components/AuthGate";
import type { Comment, History, Status, Task } from "@/lib/types";
import { apiDelete, apiGet, apiPost, apiPut } from "@/lib/clientApi";

function normStatus(s: any): Status {
  const v = String(s || "").trim().toLowerCase().replace(/\s+/g, " ");
  if (v === "inreview" || v === "in review") return "In Review";
  if (v === "approved") return "Approved";
  if (v === "rejected") return "Rejected";
  if (v === "done") return "Done";
  return "New";
}

export default function TaskPage({ params }: { params: { id: string } }) {
  const taskId = decodeURIComponent(params.id);

  const [loginOpen, setLoginOpen] = useState(false);
  const [task, setTask] = useState<Task | null>(null);
  const [comments, setComments] = useState<Comment[]>([]);
  const [history, setHistory] = useState<History[]>([]);
  // The role of the current user (ceo/manager/worker/requester) returned from the timeline API
  const [myRole, setMyRole] = useState<string>("");
  const [msg, setMsg] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  const [newComment, setNewComment] = useState("");

  // edit fields
  const [editOpen, setEditOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [assigneeEmail, setAssigneeEmail] = useState("");
  const [priority, setPriority] = useState("Medium");
  const [dueDate, setDueDate] = useState("");

  async function load() {
    setMsg(null);
    try {
      const data = await apiGet(`/api/tasks/${encodeURIComponent(taskId)}/timeline`);
      if (!data?.success) throw new Error(data?.message || "Failed");
      const t: Task = data.task;
      setTask({ ...t, status: normStatus(t.status) });
      setComments(data.comments || []);
      setHistory(data.history || []);
      setMyRole(data.myRole || "");

      setTitle(t.title || "");
      setDescription(t.description || "");
      setAssigneeEmail(t.assigneeEmail || "");
      setPriority(t.priority || "Medium");
      setDueDate(t.dueDate || "");
    } catch (e: any) {
      setMsg({ type: "err", text: e?.message || String(e) });
      setTask(null);
      setComments([]);
      setHistory([]);
    }
  }

  async function postComment() {
    if (!newComment.trim()) return;
    setMsg(null);
    try {
      const r = await apiPost(`/api/tasks/${encodeURIComponent(taskId)}/comments`, { comment: newComment.trim() });
      if (!r?.success) throw new Error(r?.message || "Comment failed");
      setNewComment("");
      await load();
    } catch (e: any) {
      setMsg({ type: "err", text: e?.message || String(e) });
    }
  }

  async function setStatus(status: Status) {
    setMsg(null);
    try {
      const r = await apiPost(`/api/tasks/${encodeURIComponent(taskId)}/status`, { status });
      if (!r?.success) throw new Error(r?.message || "Status failed");
      await load();
    } catch (e: any) {
      setMsg({ type: "err", text: e?.message || String(e) });
    }
  }

  async function saveEdit() {
    setMsg(null);
    try {
      const r = await apiPut(`/api/tasks/${encodeURIComponent(taskId)}`, { title, description, assigneeEmail, priority, dueDate });
      if (!r?.success) throw new Error(r?.message || "Update failed");
      setEditOpen(false);
      await load();
      setMsg({ type: "ok", text: "Task updated ✅" });
    } catch (e: any) {
      setMsg({ type: "err", text: e?.message || String(e) });
    }
  }

  async function removeTask() {
    if (!confirm("Delete this task?")) return;
    setMsg(null);
    try {
      const r = await apiDelete(`/api/tasks/${encodeURIComponent(taskId)}`);
      if (!r?.success) throw new Error(r?.message || "Delete failed");
      window.location.href = "/";
    } catch (e: any) {
      setMsg({ type: "err", text: e?.message || String(e) });
    }
  }

  useEffect(() => {
    load();
  }, [taskId]);

  return (
    <AuthGate>
      {({ email, signedIn }) => {
        const role = useMemo(() => {
          const me = email.trim().toLowerCase();
          const isOwner = String(task?.requesterEmail || "").trim().toLowerCase() === me;
          const isAssignee = String(task?.assigneeEmail || "").trim().toLowerCase() === me;
          return { isOwner, isAssignee };
        }, [email, task]);

        // Determine whether the user can edit task details or change status.  CEOs
        // and managers can always edit; owners can edit their own tasks; assignees
        // can change status and comment.  These flags drive UI button disable states.
        const canEditTask = useMemo(() => {
          if (myRole === "ceo" || myRole === "manager") return true;
          return role.isOwner;
        }, [myRole, role]);
        const canEditStatus = useMemo(() => {
          if (myRole === "ceo" || myRole === "manager") return true;
          return role.isOwner || role.isAssignee;
        }, [myRole, role]);

        return (
          <div className="container">
            <div className="header">
              <div className="row" style={{alignItems:"center"}}>
                <button className="btn btnPrimary" onClick={() => (window.location.href="/")}>← Dashboard</button>
                <div>
                  <div className="h1">Task Detail</div>
                  <div className="muted">{taskId}</div>
                </div>
              </div>
              <div className="row" style={{alignItems:"center"}}>
                <span className="pill">{signedIn ? email : "Not signed in"}</span>
                <button className="btn btnPrimary" onClick={() => setLoginOpen(true)} disabled={signedIn}>Sign in</button>
                <button className="btn btnDanger" onClick={logout} disabled={!signedIn}>Sign out</button>
              </div>
            </div>

            {!signedIn ? (
              <div className="card" style={{marginTop:14}}>
                <div className="noticeErr">Please sign in to view this task.</div>
              </div>
            ) : (
              <>
                {msg ? <div className={msg.type==="ok" ? "noticeOk" : "noticeErr"} style={{marginTop:14}}>{msg.text}</div> : null}

                <div className="card" style={{marginTop:14}}>
                  <div style={{display:"flex", justifyContent:"space-between", gap:12, flexWrap:"wrap"}}>
                    <div>
                      <div style={{fontSize:24, fontWeight:900}}>{task?.title || "-"}</div>
                      <div className="muted">Status: <span className="pill">{task?.status || "-"}</span> · Priority: <span className="pill">{task?.priority || "-"}</span></div>
                    </div>
                    <div className="row">
                      <span className="pill">{role.isOwner ? "Owner" : role.isAssignee ? "Assignee" : "Read only"}</span>
                      <button className="btn btnPrimary" onClick={load}>Refresh</button>
                    </div>
                  </div>

                  <hr />

                  <div className="row">
                    <div style={{flex:2, minWidth:280}}>
                      <div style={{fontWeight:900}}>Task Information</div>
                      <div style={{marginTop:10}}>
                        <div><b>Description:</b> {task?.description || "—"}</div>
                        <div><b>Requester:</b> {task?.requesterEmail || "—"}</div>
                        <div><b>Assignee:</b> {task?.assigneeEmail || "—"}</div>
                        <div><b>Due:</b> {task?.dueDate || "—"}</div>
                        <div className="muted" style={{marginTop:6}}>Created: {task?.createdAt || "—"} · Updated: {task?.lastUpdatedAt || "—"}</div>
                      </div>
                    </div>
                    <div style={{flex:1, minWidth:240}}>
                      <div style={{fontWeight:900}}>Quick Actions</div>
                      <div className="row" style={{marginTop:10}}>
                        <button className="btn btnSuccess" onClick={() => setStatus("Approved")} disabled={!canEditStatus}>Approve</button>
                        <button className="btn btnDanger" onClick={() => setStatus("Rejected")} disabled={!canEditStatus}>Reject</button>
                        <button className="btn btnPrimary" onClick={() => setStatus("Done")} disabled={!canEditStatus}>Done</button>
                      </div>

                      <div className="row" style={{marginTop:10}}>
                        <button className="btn btnWarn" onClick={() => setEditOpen(true)} disabled={!canEditTask}>✏️ Edit</button>
                        <button className="btn btnDanger" onClick={removeTask} disabled={!canEditTask}>🗑️ Delete</button>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="row" style={{marginTop:14}}>
                  <div className="card" style={{flex:1, minWidth:320}}>
                    <div style={{fontWeight:900}}>Comments</div>
                    <div style={{marginTop:10}}>
                      {comments.length ? comments.map(c => (
                        <div key={c.commentId} style={{padding:"10px 0", borderTop:"1px solid #e5e7eb"}}>
                          <div style={{fontWeight:800}}>{c.authorEmail}</div>
                          <div style={{marginTop:4}}>{c.comment}</div>
                          <div className="muted" style={{marginTop:4}}>{c.timestamp}</div>
                        </div>
                      )) : <div className="muted">No comments yet</div>}
                    </div>

                    <hr />
                    <textarea className="textarea" rows={3} value={newComment} onChange={(e)=>setNewComment(e.target.value)} placeholder="Add a comment..." />
                    <button className="btn btnPrimary" onClick={postComment} style={{width:"100%", marginTop:10}} disabled={!(role.isOwner || role.isAssignee)}>Post Comment</button>
                  </div>

                  <div className="card" style={{flex:1, minWidth:320}}>
                    <div style={{fontWeight:900}}>History</div>
                    <div style={{marginTop:10}}>
                      {history.length ? history.map(h => (
                        <div key={h.historyId} style={{padding:"10px 0", borderTop:"1px solid #e5e7eb"}}>
                          <div style={{fontWeight:800}}>
                            {h.action}
                            {h.oldStatus ? `: ${h.oldStatus} → ${h.newStatus}` : ""}
                            {h.comment ? ` — ${h.comment}` : ""}
                          </div>
                          <div className="muted" style={{marginTop:4}}>{h.timestamp} · {h.actorEmail}</div>
                        </div>
                      )) : <div className="muted">No history</div>}
                    </div>
                  </div>
                </div>

                {editOpen ? (
                  <div className="modalBackdrop" onClick={() => setEditOpen(false)}>
                    <div className="modal" onClick={(e)=>e.stopPropagation()}>
                      <div style={{display:"flex", justifyContent:"space-between", alignItems:"center", gap:10}}>
                        <div style={{fontWeight:900, fontSize:18}}>Edit Task</div>
                        <button className="btn" onClick={() => setEditOpen(false)}>Close</button>
                      </div>

                      <div style={{marginTop:12}} className="muted">Title *</div>
                      <input className="input" value={title} onChange={(e)=>setTitle(e.target.value)} />

                      <div style={{marginTop:10}} className="muted">Description</div>
                      <textarea className="textarea" rows={4} value={description} onChange={(e)=>setDescription(e.target.value)} />

                      <div style={{marginTop:10}} className="muted">Assignee Email *</div>
                      <input className="input" value={assigneeEmail} onChange={(e)=>setAssigneeEmail(e.target.value)} />

                      <div className="row" style={{marginTop:10}}>
                        <div style={{flex:1}}>
                          <div className="muted">Priority</div>
                          <select className="select" value={priority} onChange={(e)=>setPriority(e.target.value)}>
                            <option>High</option><option>Medium</option><option>Low</option>
                          </select>
                        </div>
                        <div style={{flex:1}}>
                          <div className="muted">Due Date</div>
                          <input className="input" type="date" value={dueDate} onChange={(e)=>setDueDate(e.target.value)} />
                        </div>
                      </div>

                      <button className="btn btnSuccess" onClick={saveEdit} style={{width:"100%", marginTop:12}}>Save</button>
                    </div>
                  </div>
                ) : null}
              </>
            )}

            <LoginModal open={loginOpen} onClose={() => setLoginOpen(false)} />
          </div>
        );
      }}
    </AuthGate>
  );
}
