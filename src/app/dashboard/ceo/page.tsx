"use client";

import { useEffect, useMemo, useState } from "react";
import { AuthGate } from "@/components/AuthGate";
import { apiGet } from "@/lib/clientApi";
import type { Task } from "@/lib/types";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  Legend,
  ResponsiveContainer,
} from "recharts";

/**
 * CEO Dashboard
 *
 * Important: Don't call apiGet() until Firebase Auth is ready and the user is
 * signed in. Otherwise apiGet() returns "Not signed in", and the dashboard
 * looks empty even though the user is authenticated.
 */
export default function CEODashboard() {
  return (
    <AuthGate>
      {({ email, signedIn }) => (
        <CEODashboardInner email={email} signedIn={signedIn} />
      )}
    </AuthGate>
  );
}

function CEODashboardInner({ email, signedIn }: { email: string; signedIn: boolean }) {
  const [tasks, setTasks] = useState<Task[]>([]);
  const [msg, setMsg] = useState<string>("");
  const [loadedOnce, setLoadedOnce] = useState(false);

  async function load() {
    setMsg("");
    try {
      const r = await apiGet("/api/tasks");
      if (!r?.success) throw new Error(r?.message || "Failed to load tasks");
      setTasks(r.tasks || []);
    } catch (e: any) {
      setMsg(e?.message || String(e));
      setTasks([]);
    }
  }

  // Load once after we confirm the user is signed in.
  useEffect(() => {
    if (!signedIn) {
      setTasks([]);
      setMsg("Not signed in");
      setLoadedOnce(false);
      return;
    }
    if (loadedOnce) return;
    setLoadedOnce(true);
    void load();
  }, [signedIn, loadedOnce]);

  const chartData = useMemo(() => {
    const statuses: Task["status"][] = [
      "Backlog",
      "Todo",
      "In Progress",
      "Blocked",
      "In Review",
      "Done",
      "Cancelled",
    ];
    const counts: Record<string, any> = {};
    tasks.forEach((t) => {
      const assignee = t.assigneeEmail || "Unassigned";
      if (!counts[assignee]) {
        counts[assignee] = { assignee };
        statuses.forEach((st) => {
          counts[assignee][st] = 0;
        });
      }
      counts[assignee][t.status] = (counts[assignee][t.status] || 0) + 1;
    });
    return Object.values(counts);
  }, [tasks]);

  return (
    <div className="container">
      <div className="header">
        <div>
          <div className="h1">CEO Dashboard</div>
          <div className="muted">Overview of all tasks by assignee</div>
        </div>
        <div className="row" style={{ alignItems: "center" }}>
          <span className="pill">{signedIn ? email : "Not signed in"}</span>
        </div>
      </div>

      {msg ? <div className="noticeErr" style={{ marginTop: 14 }}>{msg}</div> : null}

      <div className="card" style={{ marginTop: 14 }}>
        <div style={{ fontWeight: 900, marginBottom: 10 }}>Tasks by Assignee</div>
        {!signedIn ? (
          <div className="muted">Sign in to view the dashboard.</div>
        ) : chartData.length ? (
          <ResponsiveContainer width="100%" height={400}>
            <BarChart data={chartData} margin={{ top: 20, right: 30, left: 0, bottom: 5 }}>
              <XAxis dataKey="assignee" interval={0} angle={-45} textAnchor="end" height={80} />
              <YAxis allowDecimals={false} />
              <Tooltip />
              <Legend />
              <Bar dataKey="Backlog" stackId="a" name="Backlog" />
              <Bar dataKey="Todo" stackId="a" name="Todo" />
              <Bar dataKey="In Progress" stackId="a" name="In Progress" />
              <Bar dataKey="Blocked" stackId="a" name="Blocked" />
              <Bar dataKey="In Review" stackId="a" name="In Review" />
              <Bar dataKey="Done" stackId="a" name="Done" />
              <Bar dataKey="Cancelled" stackId="a" name="Cancelled" />
            </BarChart>
          </ResponsiveContainer>
        ) : (
          <div className="muted">No tasks found</div>
        )}
      </div>
    </div>
  );
}
