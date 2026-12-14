import { Timestamp } from "firebase-admin/firestore";
import { getAdminDb } from "./firebase/admin";
import { lastNDays } from "./time";
import type {
  DailyStat,
  IncidentDTO,
  IncidentImpact,
  IncidentSource,
  IncidentStatus,
  MonitorType,
  ProjectStatus,
  ProjectWithStats,
  StateResponse,
} from "./types";

const WINDOW_DAYS = 90;

export function toIso(value: unknown): string | null {
  if (!value) return null;
  if (value instanceof Timestamp) return value.toDate().toISOString();
  if (value instanceof Date) return value.toISOString();
  if (typeof value === "string") return value;
  if (
    typeof value === "object" &&
    value !== null &&
    "toDate" in value &&
    typeof (value as { toDate: unknown }).toDate === "function"
  ) {
    return (value as { toDate: () => Date }).toDate().toISOString();
  }
  return null;
}

export async function loadState(): Promise<StateResponse> {
  const db = getAdminDb();
  const now = new Date();
  const days = lastNDays(WINDOW_DAYS, now);

  const [projectsSnap, statsSnap, incidentsSnap] = await Promise.all([
    db.collection("projects").orderBy("createdAt", "asc").get(),
    db.collection("dailyStats").where("date", ">=", days[0]).get(),
    db.collection("incidents").orderBy("startedAt", "desc").limit(40).get(),
  ]);

  const statsByProject = new Map<string, DailyStat[]>();
  for (const doc of statsSnap.docs) {
    const data = doc.data();
    const projectId =
      typeof data.projectId === "string" ? data.projectId : doc.id.split("_")[0];
    const date = typeof data.date === "string" ? data.date : "";
    if (!projectId || !date || date < days[0]) continue;
    const list = statsByProject.get(projectId) ?? [];
    list.push({
      date,
      checks: Number(data.checks ?? 0),
      ups: Number(data.ups ?? 0),
      downs: Number(data.downs ?? 0),
    });
    statsByProject.set(projectId, list);
  }

  const projects: ProjectWithStats[] = projectsSnap.docs.map((doc) => {
    const data = doc.data();
    const stats = (statsByProject.get(doc.id) ?? []).sort((a, b) =>
      a.date.localeCompare(b.date),
    );
    const ups = stats.reduce((acc, s) => acc + s.ups, 0);
    const total = stats.reduce((acc, s) => acc + s.ups + s.downs, 0);
    return {
      id: doc.id,
      name: String(data.name ?? "Sem nome"),
      url: String(data.url ?? ""),
      type: (data.type ?? "http") as MonitorType,
      port: typeof data.port === "number" ? data.port : null,
      description: String(data.description ?? ""),
      active: data.active !== false,
      status: (data.status ?? "waiting") as ProjectStatus,
      consecutiveFailures: Number(data.consecutiveFailures ?? 0),
      lastCheckedAt: toIso(data.lastCheckedAt),
      lastStatusChangeAt: toIso(data.lastStatusChangeAt),
      createdAt: toIso(data.createdAt),
      updatedAt: toIso(data.updatedAt),
      stats,
      uptime90d: total > 0 ? ups / total : null,
    };
  });

  const projectNames = new Map(projects.map((project) => [project.id, project.name]));

  const incidents: IncidentDTO[] = [];
  for (const doc of incidentsSnap.docs) {
    const data = doc.data();
    const updatesSnap = await doc.ref
      .collection("updates")
      .orderBy("createdAt", "asc")
      .limit(100)
      .get();
    incidents.push({
      id: doc.id,
      projectId: String(data.projectId ?? ""),
      projectName: projectNames.get(String(data.projectId)) ?? null,
      title: String(data.title ?? "Incidente"),
      description: String(data.description ?? ""),
      impact: (data.impact ?? "minor") as IncidentImpact,
      status: (data.status ?? "investigating") as IncidentStatus,
      source: (data.source ?? "manual") as IncidentSource,
      maintenance: Boolean(data.maintenance),
      startedAt: toIso(data.startedAt) ?? now.toISOString(),
      resolvedAt: toIso(data.resolvedAt),
      createdBy: String(data.createdBy ?? "unknown"),
      createdAt: toIso(data.createdAt) ?? now.toISOString(),
      updatedAt: toIso(data.updatedAt) ?? now.toISOString(),
      updates: updatesSnap.docs.map((update) => ({
        id: update.id,
        status: (update.get("status") ?? "investigating") as IncidentStatus,
        message: String(update.get("message") ?? ""),
        createdAt: toIso(update.get("createdAt")) ?? now.toISOString(),
        createdBy: String(update.get("createdBy") ?? "unknown"),
      })),
    });
  }

  return {
    projects,
    incidents,
    days,
    checkedAt: now.toISOString(),
  };
}
