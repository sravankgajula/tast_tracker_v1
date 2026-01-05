"use client";

import { useEffect, useMemo, useState, useCallback } from "react";
import { AuthGate, LoginModal, logout } from "@/components/AuthGate";
import { CreateTaskModal } from "@/components/CreateTaskModal";
import { KanbanBoard } from "@/components/KanbanBoard";
import { TaskOverlay } from "@/components/TaskOverlay";
import { apiGet } from "@/lib/clientApi";
import type { Task } from "@/lib/types";

/**
 * Stats shape returned from /api/stats.
 * Keep it flexible but typed to avoid implicit-any errors in setState updaters.
 */
type Stats = {
  total?: number;
  overdue?: number;
  byStatus?: Record<string, number>;
  // You can extend this later (e.g., byAssignee, byPriority, etc.)
};

/**
 * Normalize the raw status values returned from the API into one of our canonical statuses.
 */
function normStatus(s: any): Task["status"] {
  const v = String(s || "")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, " ");
  if (v === "backlog") return "Backlog";
  if (v === "todo") return "Todo";
  if (v === "inprogress" || v === "in progress") return "In Progress";
  if (v === "blocked") return "Blocked";
  if (v === "inreview" || v === "in review") return "In Review";
  if (v === "done") return "Done";
  if (v === "cancelled" || v === "canceled") return "Cancelled";
  return "Backlog";
}

/**
 * Normalize the raw priority values returned from the API into one of our canonical priorities.
 */
function normPriority(p: any): Task["priority"] {
  const v = String(p || "").trim().toLowerCase();
  if (v === "high") return "High";
  if (v === "low") return "Low";
  return "Medium";
}

/**
 * The root page of the application. It displays a task board once the user is authenticated
 * and provides actions to sign in/out, create tasks, and filter/search the task list.
 */
export default function Page() {
  const [loginOpen, setLoginOpen] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);

  const [tasks, setTasks] = useState<Task[]>([]);
  const [stats, setStats] = useState<Stats | null>(null);
  const [msg, setMsg] = useState<string>("");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [priorityFilter, setPriorityFilter] = useState("all");
  const [view, setView] = useState<"all" | "assigned" | "requested">("all");

  const [overlayOpen, setOverlayOpen] = useState(false);
  const [overlayTaskId, setOverlayTaskId] = useState<string | null>(null);

  // Store the current user's role (ceo, manager, worker, requester). We load
  // this from the /api/auth/me endpoint once the user has signed in.
  const [userRole, setUserRole] = useState<string>("");

  // Callback invoked by AuthGate whenever the Firebase auth state changes.
  const handleUser = useCallback(async (u: any) => {
    if (u) {
      try {
        const r = await apiGet("/api/auth/me");
        if (r?.success && r.role) setUserRole(String(r.role));
        else setUserRole("");
      } catch {
        setUserRole("");
      }
    } else {
      setUserRole("");
    }
  }, []);

  /**
   * Returns a handler that will be passed into the CreateTaskModal.
   * The returned function captures the current user's email and can update the
   * local tasks state and stats optimistically when a new task is created.
   *
   * @param requesterEmail The email of the signed-in user creating the task.
   */
  function createHandleTaskCreated(requesterEmail: string) {
    return (
      taskId: string,
      data: {
        title: string;
        description: string;
        assigneeEmail: string;
        priority: string;
        dueDate: string;
      }
    ) => {
      const now = new Date().toISOString();
      const newTask: Task = {
        taskId,
        title: data.title,
        description: data.description || "",
        requesterEmail: requesterEmail,
        assigneeEmail: data.assigneeEmail || "",
        // New tasks start in Backlog (server defaults to Backlog)
        status: "Backlog",
        priority: normPriority(data.priority),
        createdAt: now,
        dueDate: data.dueDate || "",
        lastUpdatedAt: now,
      };

      setTasks((prev) => [...prev, newTask]);

      setStats((prev) => {
        if (!prev) return prev;

        // Shallow clone prev to avoid mutating state directly
        const updated: Stats = { ...prev };

        updated.total = (prev.total || 0) + 1;

        if (!updated.byStatus) updated.byStatus = {};
        // Increment the Backlog count for the new task.
        updated.byStatus.Backlog = (prev.byStatus?.Backlog || 0) + 1;

        return updated;
      });
    };
  }

  /**
   * Load statistics and tasks from the API.
   */
  const load = useCallback(async () => {
    setMsg("");
    try {
      const s = await apiGet("/api/stats");
      const t = await apiGet("/api/tasks");
      if (!s?.success) throw new Error(s?.message || "Failed stats");
      if (!t?.success) throw new Error(t?.message || "Failed tasks");

      setStats(s.stats as Stats);

      setTasks(
        (t.tasks || []).map((x: any) => ({
          ...x,
          status: normStatus(x.status),
          priority: normPriority(x.priority),
        }))
      );
    } catch (e: any) {
      setMsg(e?.message || String(e));
      setStats(null);
      setTasks([]);
    }
  }, []);

  function openTask(taskId: string) {
    window.location.href = `/task/${encodeURIComponent(taskId)}`;
  }

  function openOverlay(taskId: string) {
    setOverlayTaskId(taskId);
    setOverlayOpen(true);
  }

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return tasks.filter((t) => {
      const matchesSearch =
        !q ||
        t.title.toLowerCase().includes(q) ||
        t.description.toLowerCase().includes(q) ||
        t.taskId.toLowerCase().includes(q);

      const matchesStatus = statusFilter === "all" || t.status === statusFilter;
      const matchesPr = priorityFilter === "all" || t.priority === priorityFilter;

      return matchesSearch && matchesStatus && matchesPr;
    });
  }, [tasks, search, statusFilter, priorityFilter]);

  return (
    <AuthGate onUser={handleUser}>
      {({ email, signedIn }) => (
        <div className="container">
          <div className="header">
            <div>
              <div className="h1">📋 {process.env.NEXT_PUBLIC_APP_NAME || "Task Tracker"}</div>
              <div className="muted">Firebase Auth + Firestore</div>
            </div>

            <div className="row" style={{ alignItems: "center" }}>
              <span className="pill">{signedIn ? email : "Not signed in"}</span>

              <button className={"btn btnPrimary"} onClick={() => setLoginOpen(true)} disabled={signedIn}>
                Sign in
              </button>

              <button className={"btn btnDanger"} onClick={logout} disabled={!signedIn}>
                Sign out
              </button>

              {signedIn && userRole === "ceo" ? (
                <button className="btn" onClick={() => (window.location.href = "/dashboard/ceo")}>
                  CEO Dashboard
                </button>
              ) : null}

              {signedIn && userRole === "manager" ? (
                <button className="btn" onClick={() => (window.location.href = "/dashboard/manager")}>
                  Manager Dashboard
                </button>
              ) : null}
            </div>
          </div>

          {!signedIn ? (
            <div className="card" style={{ marginTop: 14 }}>
              <div className="noticeErr">Please sign in to load tasks.</div>
            </div>
          ) : (
            <>
              {msg ? (
                <div className="noticeErr" style={{ marginTop: 14 }}>
                  {msg}
                </div>
              ) : null}

              <div className="gridStats" style={{ marginTop: 14 }}>
                <div className="card">
                  <div style={{ fontSize: 28, fontWeight: 900 }}>{stats?.total ?? "-"}</div>
                  <div className="muted">Total</div>
                </div>
                <div className="card">
                  <div style={{ fontSize: 28, fontWeight: 900 }}>{stats?.byStatus?.Backlog ?? "-"}</div>
                  <div className="muted">Backlog</div>
                </div>
                <div className="card">
                  <div style={{ fontSize: 28, fontWeight: 900 }}>{stats?.byStatus?.["In Progress"] ?? "-"}</div>
                  <div className="muted">In Progress</div>
                </div>
                <div className="card">
                  <div style={{ fontSize: 28, fontWeight: 900 }}>{stats?.byStatus?.Done ?? "-"}</div>
                  <div className="muted">Done</div>
                </div>
                <div className="card">
                  <div style={{ fontSize: 28, fontWeight: 900 }}>{stats?.overdue ?? "-"}</div>
                  <div className="muted">Overdue</div>
                </div>
              </div>

              <div className="card" style={{ marginTop: 14 }}>
                <div style={{ fontWeight: 900, marginBottom: 10 }}>Quick Actions</div>
                <div className="row">
                  <button className="btn btnPrimary" onClick={() => setCreateOpen(true)}>
                    + Create Task
                  </button>
                  <button className="btn btnWarn" onClick={() => window.open("/api/export.csv", "_blank")}>
                    📥 Export CSV
                  </button>
                  <button className="btn btnPrimary" onClick={load}>
                    🔄 Refresh
                  </button>
                </div>
              </div>

              <div className="card" style={{ marginTop: 14 }}>
                <div style={{ fontWeight: 900, marginBottom: 10 }}>Search & Filter</div>
                <div className="row">
                  <input
                    className="input"
                    style={{ flex: 2, minWidth: 240 }}
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Search tasks..."
                  />

                  <select
                    className="select"
                    style={{ flex: 1, minWidth: 160 }}
                    value={statusFilter}
                    onChange={(e) => setStatusFilter(e.target.value)}
                  >
                    <option value="all">All Status</option>
                    <option>Backlog</option>
                    <option>Todo</option>
                    <option>In Progress</option>
                    <option>Blocked</option>
                    <option>In Review</option>
                    <option>Done</option>
                    <option>Cancelled</option>
                  </select>

                  <select
                    className="select"
                    style={{ flex: 1, minWidth: 160 }}
                    value={priorityFilter}
                    onChange={(e) => setPriorityFilter(e.target.value)}
                  >
                    <option value="all">All Priority</option>
                    <option>High</option>
                    <option>Medium</option>
                    <option>Low</option>
                  </select>
                </div>

                <div className="row" style={{ marginTop: 12 }}>
                  <button className={"btn " + (view === "all" ? "btnPrimary" : "")} onClick={() => setView("all")}>
                    All tasks
                  </button>
                  <button
                    className={"btn " + (view === "assigned" ? "btnPrimary" : "")}
                    onClick={() => setView("assigned")}
                  >
                    Assigned to me
                  </button>
                  <button
                    className={"btn " + (view === "requested" ? "btnPrimary" : "")}
                    onClick={() => setView("requested")}
                  >
                    Requested by me
                  </button>
                </div>
              </div>

              <div className="card" style={{ marginTop: 14 }}>
                <div style={{ fontWeight: 900, marginBottom: 10 }}>Task Board (Kanban)</div>
                <KanbanBoard
                  tasks={filtered.filter((t) => {
                    const me = email.trim().toLowerCase();
                    if (view === "assigned") return t.assigneeEmail.trim().toLowerCase() === me;
                    if (view === "requested") return t.requesterEmail.trim().toLowerCase() === me;
                    return true;
                  })}
                  onOpen={openTask}
                  onEdit={openOverlay}
                />
              </div>

              <CreateTaskModal
                open={createOpen}
                onClose={() => setCreateOpen(false)}
                onCreated={createHandleTaskCreated(email)}
              />

              <TaskOverlay
                open={overlayOpen}
                onClose={() => setOverlayOpen(false)}
                taskId={overlayTaskId}
                currentEmail={email}
                taskFromList={tasks.find((t) => t.taskId === overlayTaskId) || null}
                onSaved={() => {}}
              />
            </>
          )}

          <LoginModal open={loginOpen} onClose={() => setLoginOpen(false)} />
          {signedIn ? <AutoLoad onLoad={load} /> : null}
        </div>
      )}
    </AuthGate>
  );
}

function AutoLoad({ onLoad }: { onLoad: () => void }) {
  useEffect(() => {
    onLoad();
  }, [onLoad]);
  return null;
}
