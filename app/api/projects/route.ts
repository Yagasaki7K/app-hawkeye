import { NextRequest } from "next/server";
import { Timestamp } from "firebase-admin/firestore";
import { requireAdmin } from "@/lib/auth-server";
import { getAdminDb } from "@/lib/firebase/admin";
import { handleApiError, noStoreJson } from "@/lib/http";
import { parseProjectInput } from "@/lib/validation";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    await requireAdmin(req);
    const input = parseProjectInput(await req.json());
    const db = getAdminDb();
    const now = Timestamp.now();
    const ref = await db.collection("projects").add({
      ...input,
      status: "waiting",
      consecutiveFailures: 0,
      lastCheckedAt: null,
      lastStatusChangeAt: null,
      createdAt: now,
      updatedAt: now,
    });
    return noStoreJson({ id: ref.id }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
