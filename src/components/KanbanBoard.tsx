"use client";

import type { Task } from "@/lib/types";

function prClass(p: string) {
  const v = String(p || "").toLowerCase();
  if (v === "high") return "high";
  if (v === "low") return "low";
  return "medium";
}

export function KanbanBoard(props: {
  tasks: Task[];
  onOpen: (taskId: string) => void;
  onEdit: (taskId: string) => void;
}) {
  // Define the order of statuses for the board. These match the extended Status type.
  const statuses: Task["status"][] = [
    "Backlog",
    "Todo",
    "In Progress",
    "Blocked",
    "In Review",
    "Done",
    "Cancelled",
  ];

  return (
    <div className="kanban">
      {statuses.map((st) => {
        const list = props.tasks.filter(t => t.status === st);
        return (
          <div className="col" key={st}>
            <div style={{fontWeight:900, fontSize:13, marginBottom:10}}>{st} ({list.length})</div>
            {list.map(t => (
              <div key={t.taskId} className={"task " + prClass(t.priority)} onClick={() => props.onOpen(t.taskId)}>
                <button className="iconBtn" onClick={(e)=>{ e.stopPropagation(); props.onEdit(t.taskId); }}>✏️</button>
                <div className="taskTitle">{t.title || "Untitled"}</div>
                <div className="taskMeta">ID: {t.taskId}</div>
                {t.dueDate ? <div className="taskMeta">Due: {t.dueDate}</div> : null}
                {t.assigneeEmail ? <div className="taskMeta" style={{marginTop:6}}><span className="pill">{t.assigneeEmail.split("@")[0]}</span></div> : null}
              </div>
            ))}
            {!list.length ? <div className="muted">No tasks</div> : null}
          </div>
        );
      })}
    </div>
  );
}
