export type Status =
  | "Backlog"
  | "Todo"
  | "In Progress"
  | "Blocked"
  | "In Review"
  | "Done"
  | "Cancelled";

export type Priority = "High" | "Medium" | "Low";

export type Role = "ceo" | "manager" | "worker" | "requester";

export type User = {
  userId: string;
  email: string;
  name?: string;
  role: Role;
  teamId?: string;
  createdAt: string;
  deactivatedAt?: string;
  notificationPrefs?: Record<string, any>;
};

export type Team = {
  teamId: string;
  name: string;
  managerId: string;
  createdAt: string;
};

export type Task = {
  taskId: string;
  title: string;
  description: string;
  requesterEmail: string;
  requesterId?: string;
  assigneeEmail: string;
  assigneeId?: string;
  managerId?: string;
  teamId?: string;
  status: Status;
  priority: Priority;
  createdAt: string;
  dueDate: string;
  lastUpdatedAt: string;
  watchers?: string[];
  tags?: string[];
  archived?: boolean;
};

export type Comment = {
  commentId: string;
  taskId: string;
  authorEmail: string;
  authorId?: string;
  body: string;
  mentions?: string[];
  createdAt: string;
  editedAt?: string;
  deleted?: boolean;
};

export type AuditEvent = {
  eventId: string;
  taskId: string;
  actorId: string;
  eventType: string;
  timestamp: string;
  before?: Record<string, any>;
  after?: Record<string, any>;
  metadata?: Record<string, any>;
};

// Keep History for backwards compatibility
export type History = {
  historyId: string;
  taskId: string;
  action: string;
  oldStatus: string;
  newStatus: string;
  actorEmail: string;
  comment: string;
  timestamp: string;
};
