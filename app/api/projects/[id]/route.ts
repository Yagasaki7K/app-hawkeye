import { NextRequest } from "next/server";
import { Timestamp } from "firebase-admin/firestore";
import { requireAdmin } from "@/lib/auth-server";
import { getAdminDb } from "@/lib/firebase/admin";
import { ApiError, handleApiError, noStoreJson } from "@/lib/http";
import { parseProjectInput } from "@/lib/validation";

export const dynamic = "force-dynamic";

type RouteContext = { params: Promise<{ id: string }> };

export async function PATCH(req: NextRequest, { params }: RouteContext) {
  try {
    await requireAdmin(req);
    const { id } = await params;
    const input = parseProjectInput(await req.json());
    const db = getAdminDb();
    const ref = db.collection("projects").doc(id);
    const snap = await ref.get();
    if (!snap.exists) throw new ApiError(404, "Projeto não encontrado.");
    await ref.update({ ...input, updatedAt: Timestamp.now() });
    return noStoreJson({ id });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(req: NextRequest, { params }: RouteContext) {
  try {
    await requireAdmin(req);
    const { id } = await params;
    const db = getAdminDb();
    const ref = db.collection("projects").doc(id);
    const snap = await ref.get();
    if (!snap.exists) throw new ApiError(404, "Projeto não encontrado.");

    // Remove the project and its daily stats (incidents stay as history).
    const statsSnap = await db
      .collection("dailyStats")
      .where("projectId", "==", id)
      .get();
    let batch = db.batch();
    let pending = 0;
    for (const doc of statsSnap.docs) {
      batch.delete(doc.ref);
      pending++;
      if (pending >= 400) {
        await batch.commit();
        batch = db.batch();
        pending = 0;
      }
    }
    batch.delete(ref);
    await batch.commit();

    return noStoreJson({ id, deleted: true });
  } catch (error) {
    return handleApiError(error);
  }
}
