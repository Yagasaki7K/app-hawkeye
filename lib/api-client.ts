import { getClientAuth } from "./firebase/client";

/** fetch wrapper that attaches the current Firebase ID token. */
export async function apiFetch<T>(
  path: string,
  init: RequestInit = {},
): Promise<T> {
  const user = getClientAuth().currentUser;
  const token = user ? await user.getIdToken() : null;

  const headers: Record<string, string> = {
    ...(init.body ? { "content-type": "application/json" } : {}),
    ...(token ? { authorization: `Bearer ${token}` } : {}),
    ...((init.headers as Record<string, string>) ?? {}),
  };

  const response = await fetch(path, {
    ...init,
    headers,
    cache: "no-store",
  });

  const data = await response.json().catch(() => null);
  if (!response.ok) {
    throw new Error(
      (data as { error?: string } | null)?.error ?? `Erro ${response.status}`,
    );
  }
  return data as T;
}
