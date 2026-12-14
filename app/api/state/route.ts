import { handleApiError, noStoreJson } from "@/lib/http";
import { loadState } from "@/lib/state";

export const dynamic = "force-dynamic";

/** Read-only state (no checks are triggered). */
export async function GET() {
  try {
    return noStoreJson(await loadState());
  } catch (error) {
    return handleApiError(error);
  }
}
