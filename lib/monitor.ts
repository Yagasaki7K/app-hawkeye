import { Timestamp, type DocumentData } from "firebase-admin/firestore";
import { checkTarget, type CheckResult } from "./check";
import { sendDiscordIncidentNotice, type DiscordIncidentNotice } from "./discord";
import { getAdminDb } from "./firebase/admin";
import { dayKey } from "./time";
import type { IncidentImpact, MonitorType, ProjectStatus } from "./types";

const LOCK_PATH = "meta/checkLock";
const LOCK_MS = 30_000;

interface ProjectRecord extends DocumentData {
  id: string;
  name?: string;
  type?: MonitorType;
  url?: string;
  port?: number | null;
}

interface IncidentRecord extends DocumentData {
  id: string;
  projectId?: string;
  source?: "auto" | "manual";
  maintenance?: boolean;
  startedAt?: Timestamp;
  resolvedAt?: Timestamp | null;
  impact?: IncidentImpact;
}

/**
 * Runs one check pass over active projects.
 * A global 30s lock in meta/checkLock keeps repeated visits from hammering
 * targets or the Firestore write quota. Returns { ran: false } when locked.
 */
export async function runChecks(): Promise<{ ran: boolean }> {
  const db = getAdminDb();
  const now = new Date();
  const lockRef = db.doc(LOCK_PATH);

  const acquired = await db.runTransaction(async (tx) => {
    const snap = await tx.get(lockRef);
    const last = snap.get("lastCheckedAt");
    const lastDate = last instanceof Timestamp ? last.toDate() : null;
    if (lastDate && now.getTime() - lastDate.getTime() < LOCK_MS) {
      return false;
    }
    tx.set(lockRef, { lastCheckedAt: Timestamp.fromDate(now) }, { merge: true });
    return true;
  });
  if (!acquired) return { ran: false };

  const snap = await db.collection("projects").where("active", "==", true).get();
  const projects = snap.docs.map(
    (doc) => ({ id: doc.id, ...doc.data() }) as ProjectRecord,
  );

  const chunks: ProjectRecord[][] = [];
  for (let i = 0; i < projects.length; i += 5) {
    chunks.push(projects.slice(i, i + 5));
  }
  for (const chunk of chunks) {
    await Promise.allSettled(
      chunk.map(async (project) => {
        const check = await checkTarget({
          type: project.type ?? "http",
          url: project.url ?? "",
          port: project.port ?? null,
        });
        try {
          await applyCheck(project.id, check, new Date());
        } catch (error) {
          console.error(`[check] falha ao gravar ${project.id}:`, error);
        }
      }),
    );
  }

  return { ran: true };
}

async function applyCheck(
  projectId: string,
  check: CheckResult,
  now: Date,
): Promise<void> {
  const db = getAdminDb();
  const projectRef = db.collection("projects").doc(projectId);
  const statsRef = db.collection("dailyStats").doc(`${projectId}_${dayKey(now)}`);

  const openSnap = await db
    .collection("incidents")
    .where("projectId", "==", projectId)
    .where("resolvedAt", "==", null)
    .get();
  const open = openSnap.docs.map(
    (doc) => ({ id: doc.id, ...doc.data() }) as IncidentRecord,
  );
  const autoOpen = open.find((incident) => incident.source === "auto") ?? null;
  const maintenanceOpen = open.some(
    (incident) => incident.source === "manual" && incident.maintenance === true,
  );
  const manualBlocking = open.some(
    (incident) => incident.source === "manual" && incident.maintenance !== true,
  );
  const autoRef = autoOpen
    ? db.collection("incidents").doc(autoOpen.id)
    : null;

  const notice = await db.runTransaction<DiscordIncidentNotice | null>(
    async (tx) => {
      const projectSnap = await tx.get(projectRef);
      if (!projectSnap.exists) return null;
      const project = projectSnap.data() ?? {};
      const prevStatus = (project.status ?? "waiting") as ProjectStatus;
      const prevFailures = Number(project.consecutiveFailures ?? 0);
      const failures = check.up ? 0 : prevFailures + 1;

      let status: ProjectStatus = prevStatus;
      if (maintenanceOpen) status = "maintenance";
      else if (manualBlocking) status = "down";
      else if (check.up) status = "up";
      else if (failures >= 3) status = "down";
      // 1-2 failures: keep previous status until the 3-failure threshold.

      const projectUpdate: DocumentData = {
        consecutiveFailures: failures,
        lastCheckedAt: Timestamp.fromDate(now),
        updatedAt: Timestamp.fromDate(now),
        status,
      };
      if (status !== prevStatus) {
        projectUpdate.lastStatusChangeAt = Timestamp.fromDate(now);
      }
      tx.set(projectRef, projectUpdate, { merge: true });

      // One summary document per project per day: keeps writes well under quota.
      const statsSnap = await tx.get(statsRef);
      const prevStats = statsSnap.data() ?? {};
      tx.set(
        statsRef,
        {
          projectId,
          date: dayKey(now),
          checks: Number(prevStats.checks ?? 0) + 1,
          ups: Number(prevStats.ups ?? 0) + (check.up ? 1 : 0),
          downs: Number(prevStats.downs ?? 0) + (check.up ? 0 : 1),
          updatedAt: Timestamp.fromDate(now),
        },
        { merge: true },
      );

      const projectName = String(project.name ?? "Projeto");

      if (check.up && autoRef) {
        const autoSnap = await tx.get(autoRef);
        if (autoSnap.exists && !autoSnap.get("resolvedAt")) {
          const startedAt =
            (autoSnap.get("startedAt") as Timestamp | undefined)?.toDate() ?? now;
          tx.update(autoRef, {
            status: "resolved",
            resolvedAt: Timestamp.fromDate(now),
            updatedAt: Timestamp.fromDate(now),
          });
          tx.set(autoRef.collection("updates").doc(), {
            status: "resolved",
            message: "Serviço voltou ao ar automaticamente.",
            createdAt: Timestamp.fromDate(now),
            createdBy: "system",
          });
          return {
            event: "recovered",
            incidentId: autoRef.id,
            projectName,
            title: `🟢 ${projectName} voltou ao ar`,
            description: "A checagem automática voltou a responder com sucesso.",
            impact: (autoSnap.get("impact") ?? "major") as IncidentImpact,
            startedAt,
            endedAt: now,
          };
        }
      }

      if (!check.up && failures >= 3 && !autoRef) {
        const incidentRef = db.collection("incidents").doc();
        tx.set(incidentRef, {
          projectId,
          title: `${projectName} está fora do ar`,
          description: `Checagem automática falhou ${failures}x seguidas (${check.detail}).`,
          impact: "major",
          status: "investigating",
          source: "auto",
          maintenance: false,
          startedAt: Timestamp.fromDate(now),
          resolvedAt: null,
          createdBy: "system",
          createdAt: Timestamp.fromDate(now),
          updatedAt: Timestamp.fromDate(now),
        });
        tx.set(incidentRef.collection("updates").doc(), {
          status: "investigating",
          message: `Falha automática: ${check.detail}`,
          createdAt: Timestamp.fromDate(now),
          createdBy: "system",
        });
        return {
          event: "created",
          incidentId: incidentRef.id,
          projectName,
          title: `🔴 ${projectName} está fora do ar`,
          description: check.detail,
          impact: "major",
          source: "auto",
          startedAt: now,
          endedAt: null,
        };
      }

      return null;
    },
  );

  if (notice) {
    await sendDiscordIncidentNotice(notice);
  }
}
