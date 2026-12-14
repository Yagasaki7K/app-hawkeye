export type MonitorType = "http" | "dns" | "tcp";
export type ProjectStatus = "up" | "down" | "maintenance" | "waiting";
export type IncidentImpact = "minor" | "major" | "critical";
export type IncidentStatus =
  | "investigating"
  | "identified"
  | "monitoring"
  | "resolved";
export type IncidentSource = "auto" | "manual";
export type UserRole = "admin" | "user";

export interface DailyStat {
  date: string;
  checks: number;
  ups: number;
  downs: number;
}

export interface ProjectDTO {
  id: string;
  name: string;
  url: string;
  type: MonitorType;
  port: number | null;
  description: string;
  active: boolean;
  status: ProjectStatus;
  consecutiveFailures: number;
  lastCheckedAt: string | null;
  lastStatusChangeAt: string | null;
  createdAt: string | null;
  updatedAt: string | null;
}

export interface IncidentUpdateDTO {
  id: string;
  status: IncidentStatus;
  message: string;
  createdAt: string;
  createdBy: string;
}

export interface IncidentDTO {
  id: string;
  projectId: string;
  projectName: string | null;
  title: string;
  description: string;
  impact: IncidentImpact;
  status: IncidentStatus;
  source: IncidentSource;
  maintenance: boolean;
  startedAt: string;
  resolvedAt: string | null;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
  updates: IncidentUpdateDTO[];
}

export interface ProjectWithStats extends ProjectDTO {
  stats: DailyStat[];
  uptime90d: number | null;
}

export interface StateResponse {
  projects: ProjectWithStats[];
  incidents: IncidentDTO[];
  days: string[];
  checkedAt: string;
}
