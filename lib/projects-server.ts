import { Timestamp } from "firebase-admin/firestore";
import { getAdminDb } from "./firebase/admin";
import type { ProjectStatus } from "./types";

/**
 * Recomputes a project status after a manual incident changed.
 * Rules: open maintenance incident => maintenance; any other open incident =>
 * down; otherwise up (or waiting when it was never checked).
 */
export async function recomputeProjectStatus(projectId: string): Promise<void> {
  const db = getAdminDb();
  const projectRef = db.collection("projects").doc(projectId);
  const openSnap = await db
    .collection("incidents")
    .where("projectId", "==", projectId)
    .where("resolvedAt", "==", null)
    .get();
  const open = openSnap.docs.map((doc) => doc.data());

  await db.runTransaction(async (tx) => {
    const snap = await tx.get(projectRef);
    if (!snap.exists) return;
    const data = snap.data() ?? {};
    const maintenance = open.some((incident) => incident.maintenance === true);
    const blocking = open.some((incident) => incident.maintenance !== true);

    let status: ProjectStatus;
    if (maintenance) status = "maintenance";
    else if (blocking) status = "down";
    else if (data.lastCheckedAt) status = "up";
    else status = "waiting";

    if (status !== data.status) {
      tx.set(
        projectRef,
        {
          status,
          lastStatusChangeAt: Timestamp.now(),
          updatedAt: Timestamp.now(),
        },
        { merge: true },
      );
    }
  });
}
