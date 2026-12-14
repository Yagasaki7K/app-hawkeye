import { NextRequest } from "next/server";
import { authenticate } from "@/lib/auth-server";
import { handleApiError, noStoreJson } from "@/lib/http";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const user = await authenticate(req);
    return noStoreJson({ uid: user.uid, email: user.email, role: user.role });
  } catch (error) {
    return handleApiError(error);
  }
}
