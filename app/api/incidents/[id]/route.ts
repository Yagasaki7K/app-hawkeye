import { NextRequest } from "next/server";
import { Timestamp, type DocumentData } from "firebase-admin/firestore";
import { requireAdmin } from "@/lib/auth-server";
import { sendDiscordIncidentNotice } from "@/lib/discord";
import { getAdminDb } from "@/lib/firebase/admin";
import { ApiError, handleApiError, noStoreJson } from "@/lib/http";
import { recomputeProjectStatus } from "@/lib/projects-server";
import { parseIncidentInput } from "@/lib/validation";
import type { IncidentImpact } from "@/lib/types";

export const dynamic = "force-dynamic";

type RouteContext = { params: Promise<{ id: string }> };

export async function PATCH(req: NextRequest, { params }: RouteContext) {
  try {
    const user = await requireAdmin(req);
    const { id } = await params;
    const input = parseIncidentInput(await req.json(), { partial: true });

    const db = getAdminDb();
    const ref = db.collection("incidents").doc(id);
    const snap = await ref.get();
    if (!snap.exists) throw new ApiError(404, "Incidente não encontrado.");
    const current = snap.data() ?? {};

    const now = Timestamp.now();
    const update: DocumentData = { updatedAt: now };

    if (input.title !== undefined) update.title = input.title;
    if (input.description !== undefined) update.description = input.description;
    if (input.impact !== undefined) update.impact = input.impact;
    if (input.startedAt !== undefined) update.startedAt = Timestamp.fromDate(input.startedAt);
    if (input.maintenance !== undefined) update.maintenance = input.maintenance;

    if (input.resolvedAt !== undefined) {
      update.resolvedAt = input.resolvedAt
        ? Timestamp.fromDate(input.resolvedAt)
        : null;
      // Reopening a resolved incident must not leave status "resolved".
      update.status = input.resolvedAt
        ? "resolved"
        : (input.status ??
          (current.resolvedAt ? "investigating" : current.status) ??
          "investigating");
    } else if (input.status !== undefined) {
      update.status = input.status;
    }

    const batch = db.batch();
    batch.update(ref, update);
    if (input.message) {
      batch.set(ref.collection("updates").doc(), {
        status: update.status ?? current.status ?? "investigating",
        message: input.message,
        createdAt: now,
        createdBy: user.uid,
      });
    }
    await batch.commit();

    const projectId = String(current.projectId ?? "");
    if (projectId) await recomputeProjectStatus(projectId);

    const newlyResolved =
      input.resolvedAt !== undefined &&
      input.resolvedAt !== null &&
      !current.resolvedAt;
    if (newlyResolved) {
      const projectSnap = projectId
        ? await db.collection("projects").doc(projectId).get()
        : null;
      await sendDiscordIncidentNotice({
        event: "resolved",
        incidentId: id,
        projectName: String(projectSnap?.get("name") ?? "Projeto"),
        title: `✅ Resolvido: ${String(update.title ?? current.title ?? "Incidente")}`,
        description: input.message ?? String(current.description ?? ""),
        impact: (update.impact ?? current.impact ?? "minor") as IncidentImpact,
        statusLabel: "Resolvido",
        maintenance: Boolean(update.maintenance ?? current.maintenance),
        startedAt:
          (update.startedAt as Timestamp | undefined)?.toDate() ??
          (current.startedAt as Timestamp | undefined)?.toDate() ??
          new Date(),
        endedAt: input.resolvedAt,
      });
    }

    return noStoreJson({ id, updated: true });
  } catch (error) {
    return handleApiError(error);
  }
}
