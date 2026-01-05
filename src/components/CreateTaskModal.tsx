"use client";

import { useState } from "react";
import { apiPost } from "@/lib/clientApi";

export function CreateTaskModal(props: {
  open: boolean;
  onClose: () => void;
  /**
   * Invoked when the task has been created on the server.  The first
   * argument is the taskId returned from the API.  The second argument
   * contains the same data that was submitted to the API (title,
   * description, assigneeEmail, priority, dueDate).  Consumers can
   * use this information to optimistically update local state without
   * issuing another API call.
   */
  onCreated: (
    taskId: string,
    data: {
      title: string;
      description: string;
      assigneeEmail: string;
      priority: string;
      dueDate: string;
    }
  ) => void;
}) {
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [assigneeEmail, setAssigneeEmail] = useState("");
  const [priority, setPriority] = useState("Medium");
  const [dueDate, setDueDate] = useState("");
  const [msg, setMsg] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  async function submit() {
    setMsg(null);
    try {
      const r = await apiPost("/api/tasks", { title, description, assigneeEmail, priority, dueDate });
      if (!r?.success) throw new Error(r?.message || "Create failed");
      // Pass both the new task ID and the submitted data back to the caller so
      // they can update local state without reloading from the server.
      props.onCreated(r.taskId, { title, description, assigneeEmail, priority, dueDate });
      props.onClose();
      setTitle(""); setDescription(""); setAssigneeEmail(""); setPriority("Medium"); setDueDate("");
    } catch (e: any) {
      setMsg({ type: "err", text: e?.message || String(e) });
    }
  }

  if (!props.open) return null;

  return (
    <div className="modalBackdrop" onClick={props.onClose}>
      <div className="modal" onClick={(e)=>e.stopPropagation()}>
        <div style={{display:"flex", justifyContent:"space-between", alignItems:"center", gap:10}}>
          <div style={{fontWeight:900, fontSize:18}}>Create Task</div>
          <button className="btn" onClick={props.onClose}>Close</button>
        </div>

        {msg ? <div className={msg.type==="ok" ? "noticeOk" : "noticeErr"} style={{marginTop:10}}>{msg.text}</div> : null}

        <div style={{marginTop:12}}>
          <div className="muted">Title *</div>
          <input className="input" value={title} onChange={(e)=>setTitle(e.target.value)} />
        </div>

        <div style={{marginTop:10}}>
          <div className="muted">Description</div>
          <textarea className="textarea" rows={4} value={description} onChange={(e)=>setDescription(e.target.value)} />
        </div>

        <div style={{marginTop:10}}>
          <div className="muted">Assignee Email *</div>
          <input className="input" value={assigneeEmail} onChange={(e)=>setAssigneeEmail(e.target.value)} placeholder="assignee@example.com" />
        </div>

        <div className="row" style={{marginTop:10}}>
          <div style={{flex:1}}>
            <div className="muted">Priority</div>
            <select className="select" value={priority} onChange={(e)=>setPriority(e.target.value)}>
              <option>High</option>
              <option>Medium</option>
              <option>Low</option>
            </select>
          </div>
          <div style={{flex:1}}>
            <div className="muted">Due Date</div>
            <input className="input" type="date" value={dueDate} onChange={(e)=>setDueDate(e.target.value)} />
          </div>
        </div>

        <button className="btn btnSuccess" onClick={submit} style={{width:"100%", marginTop:12}}>Create</button>
      </div>
    </div>
  );
}
