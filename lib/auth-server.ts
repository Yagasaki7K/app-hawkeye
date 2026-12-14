import type { NextRequest } from "next/server";
import { getAdminAuth, getAdminDb } from "@/lib/firebase/admin";
import { ApiError } from "@/lib/http";
import type { UserRole } from "@/lib/types";

export interface AuthedUser {
  uid: string;
  email: string | null;
  role: UserRole;
}

export async function authenticate(req: NextRequest): Promise<AuthedUser> {
  const header = req.headers.get("authorization");
  if (!header?.startsWith("Bearer ")) {
    throw new ApiError(401, "Token de autenticação ausente.");
  }
  const token = header.slice("Bearer ".length).trim();
  if (!token) throw new ApiError(401, "Token de autenticação ausente.");

  let decoded;
  try {
    decoded = await getAdminAuth().verifyIdToken(token);
  } catch {
    throw new ApiError(401, "Token inválido ou expirado.");
  }

  const userSnap = await getAdminDb()
    .collection("users")
    .doc(decoded.uid)
    .get();
  const role: UserRole = userSnap.data()?.role === "admin" ? "admin" : "user";

  return { uid: decoded.uid, email: decoded.email ?? null, role };
}

export async function requireAdmin(req: NextRequest): Promise<AuthedUser> {
  const user = await authenticate(req);
  if (user.role !== "admin") {
    throw new ApiError(403, "Apenas administradores podem executar esta ação.");
  }
  return user;
}
