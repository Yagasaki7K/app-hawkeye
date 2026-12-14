import { NextRequest } from "next/server";
import { Timestamp } from "firebase-admin/firestore";
import { requireAdmin } from "@/lib/auth-server";
import { sendDiscordIncidentNotice } from "@/lib/discord";
import { getAdminDb } from "@/lib/firebase/admin";
import { ApiError, handleApiError, noStoreJson } from "@/lib/http";
import { recomputeProjectStatus } from "@/lib/projects-server";
import { parseIncidentInput } from "@/lib/validation";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const user = await requireAdmin(req);
    const input = parseIncidentInput(await req.json());

    const db = getAdminDb();
    const projectRef = db.collection("projects").doc(input.projectId!);
    const projectSnap = await projectRef.get();
    if (!projectSnap.exists) throw new ApiError(404, "Projeto não encontrado.");

    const now = Timestamp.now();
    const resolvedAt = input.resolvedAt ? Timestamp.fromDate(input.resolvedAt) : null;
    const status = resolvedAt ? "resolved" : (input.status ?? "investigating");
    const incidentRef = db.collection("incidents").doc();

    const batch = db.batch();
    batch.set(incidentRef, {
      projectId: input.projectId,
      title: input.title,
      description: input.description ?? "",
      impact: input.impact ?? "minor",
      status,
      source: "manual",
      maintenance: input.maintenance ?? false,
      startedAt: Timestamp.fromDate(input.startedAt!),
      resolvedAt,
      createdBy: user.uid,
      createdAt: now,
      updatedAt: now,
    });
    batch.set(incidentRef.collection("updates").doc(), {
      status,
      message: input.description || "Incidente criado manualmente.",
      createdAt: now,
      createdBy: user.uid,
    });
    await batch.commit();

    await recomputeProjectStatus(input.projectId!);
    await sendDiscordIncidentNotice({
      event: resolvedAt ? "resolved" : "created",
      incidentId: incidentRef.id,
      projectName: String(projectSnap.get("name") ?? "Projeto"),
      title: `⚠️ ${input.title}`,
      description: input.description,
      impact: input.impact,
      source: "manual",
      statusLabel: resolvedAt ? "Resolvido" : input.maintenance ? "Manutenção" : "Incidente manual",
      maintenance: input.maintenance,
      startedAt: input.startedAt!,
      endedAt: resolvedAt?.toDate() ?? null,
    });

    return noStoreJson({ id: incidentRef.id }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
