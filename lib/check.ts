import dns from "node:dns/promises";
import net from "node:net";
import { assertPublicHost, assertSaneHostname, safeFetch } from "./ssrf";
import type { MonitorType } from "./types";

export interface CheckTarget {
  type: MonitorType;
  url: string;
  port?: number | null;
}

export interface CheckResult {
  up: boolean;
  detail: string;
  latencyMs: number;
}

const CHECK_TIMEOUT_MS = 10_000;

/** Accepts a host, a host:port or a full URL and returns just the hostname. */
export function normalizeHost(input: string): string {
  let value = input.trim();
  value = value.replace(/^[a-z][a-z0-9+.-]*:\/\//i, "");
  value = value.split("/")[0].split("?")[0].split("#")[0];
  value = value.replace(/^.*@/, "");
  if (value.startsWith("[")) {
    const end = value.indexOf("]");
    if (end !== -1) return value.slice(0, end + 1);
  }
  return value.replace(/:\d+$/, "");
}

async function checkHttp(url: string): Promise<CheckResult> {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    throw new Error("URL inválida.");
  }
  const started = Date.now();
  const response = await safeFetch(parsed.toString(), CHECK_TIMEOUT_MS);
  const latencyMs = Date.now() - started;
  return {
    up: response.status >= 200 && response.status < 300,
    detail: `HTTP ${response.status}`,
    latencyMs,
  };
}

async function checkDns(input: string): Promise<CheckResult> {
  const host = normalizeHost(input);
  assertSaneHostname(host);
  const started = Date.now();
  const addresses: string[] = [];
  let lastError: unknown = null;
  for (const resolve of [dns.resolve4, dns.resolve6]) {
    try {
      addresses.push(...(await resolve(host)));
    } catch (error) {
      lastError = error;
    }
  }
  if (!addresses.length) {
    const reason = lastError instanceof Error ? lastError.message : "sem resposta";
    throw new Error(`DNS não resolveu ${host} (${reason}).`);
  }
  const unique = [...new Set(addresses)];
  return {
    up: true,
    detail: `Resolveu ${unique.slice(0, 3).join(", ")}${unique.length > 3 ? "…" : ""}`,
    latencyMs: Date.now() - started,
  };
}

async function checkTcp(input: string, port: number): Promise<CheckResult> {
  const host = normalizeHost(input);
  if (!host) throw new Error("Host inválido.");
  await assertPublicHost(host);
  const started = Date.now();
  await new Promise<void>((resolve, reject) => {
    const socket = net.connect({ host, port });
    const timer = setTimeout(() => {
      socket.destroy();
      reject(new Error("Timeout ao conectar (10s)."));
    }, CHECK_TIMEOUT_MS);
    socket.once("connect", () => {
      clearTimeout(timer);
      socket.destroy();
      resolve();
    });
    socket.once("error", (error) => {
      clearTimeout(timer);
      socket.destroy();
      reject(error);
    });
  });
  return {
    up: true,
    detail: `TCP conectado em ${host}:${port}`,
    latencyMs: Date.now() - started,
  };
}

export async function checkTarget(target: CheckTarget): Promise<CheckResult> {
  try {
    switch (target.type) {
      case "http":
        return await checkHttp(target.url);
      case "dns":
        return await checkDns(target.url);
      case "tcp":
        return await checkTcp(target.url, target.port ?? 443);
      default:
        throw new Error("Tipo de monitor desconhecido.");
    }
  } catch (error) {
    return {
      up: false,
      detail: error instanceof Error ? error.message : "Erro desconhecido.",
      latencyMs: 0,
    };
  }
}
