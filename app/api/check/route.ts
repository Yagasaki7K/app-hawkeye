import { NextRequest } from "next/server";
import { handleApiError, noStoreJson } from "@/lib/http";
import { runChecks } from "@/lib/monitor";
import { loadState } from "@/lib/state";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

async function handleCheck() {
  await runChecks();
  const state = await loadState();
  return noStoreJson(state);
}

/** Triggered by the public status page (and its 60s polling). */
export async function POST() {
  try {
    return await handleCheck();
  } catch (error) {
    return handleApiError(error);
  }
}

/** Triggered by the Vercel cron, protected by CRON_SECRET. */
export async function GET(req: NextRequest) {
  const secret = process.env.CRON_SECRET;
  const authorization = req.headers.get("authorization");
  if (!secret || authorization !== `Bearer ${secret}`) {
    return noStoreJson({ error: "Unauthorized" }, { status: 401 });
  }
  try {
    return await handleCheck();
  } catch (error) {
    return handleApiError(error);
  }
}
