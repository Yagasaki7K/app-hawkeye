import dns from "node:dns/promises";
import net from "node:net";

function isPrivateIpv4(ip: string): boolean {
  const parts = ip.split(".").map(Number);
  if (parts.length !== 4 || parts.some((p) => !Number.isInteger(p) || p < 0 || p > 255)) {
    return true;
  }
  const [a, b] = parts;
  if (a === 0 || a === 10 || a === 127) return true;
  if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT
  if (a === 169 && b === 254) return true; // link-local / metadata
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 168) return true;
  if (a === 198 && (b === 18 || b === 19)) return true;
  if (a >= 224) return true; // multicast + reserved
  return false;
}

function isPrivateIpv6(ip: string): boolean {
  const addr = ip.toLowerCase();
  if (addr === "::" || addr === "::1") return true;
  const mapped = addr.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/);
  if (mapped) return isPrivateIpv4(mapped[1]);
  if (addr.startsWith("fc") || addr.startsWith("fd")) return true; // ULA fc00::/7
  if (/^fe[89ab]/.test(addr)) return true; // link-local fe80::/10
  if (addr.startsWith("ff")) return true; // multicast
  return false;
}

export function isPrivateAddress(address: string): boolean {
  if (net.isIPv4(address)) return isPrivateIpv4(address);
  if (net.isIPv6(address)) return isPrivateIpv6(address);
  return true;
}

function bareHost(hostname: string): string {
  return hostname.replace(/^\[|\]$/g, "").toLowerCase();
}

/** No-DNS sanity check, used by the DNS monitor where resolving is the point. */
export function assertSaneHostname(hostname: string): void {
  const host = bareHost(hostname).trim();
  if (!host || /\s/.test(host) || host.includes("/")) {
    throw new Error("Host inválido.");
  }
  if (host === "localhost" || host.endsWith(".localhost")) {
    throw new Error("Alvo local não é permitido.");
  }
  if (net.isIP(host) && isPrivateAddress(host)) {
    throw new Error("Alvo privado ou reservado não é permitido.");
  }
}

/** Resolves the host and refuses private, loopback, link-local and reserved addresses. */
export async function assertPublicHost(hostname: string): Promise<void> {
  const host = bareHost(hostname);
  if (!host) throw new Error("Host inválido.");
  if (host === "localhost" || host.endsWith(".localhost")) {
    throw new Error("Alvo local não é permitido.");
  }
  if (net.isIP(host)) {
    if (isPrivateAddress(host)) {
      throw new Error("Alvo privado ou reservado não é permitido.");
    }
    return;
  }
  let addresses: { address: string }[];
  try {
    addresses = await dns.lookup(host, { all: true, verbatim: true });
  } catch {
    throw new Error(`Não foi possível resolver o host ${host}.`);
  }
  if (!addresses.length) throw new Error(`Host ${host} sem endereços.`);
  for (const entry of addresses) {
    if (isPrivateAddress(entry.address)) {
      throw new Error("Alvo privado ou reservado não é permitido.");
    }
  }
}

const MAX_REDIRECTS = 5;

/**
 * GET with manual redirects so every hop is re-validated against the SSRF
 * guard. The timeout covers the whole chain, and response bodies are discarded
 * (we only need the status), so a huge or slow body cannot exhaust the function.
 */
export async function safeFetch(url: string, timeoutMs: number): Promise<Response> {
  let current = new URL(url);
  const deadline = Date.now() + timeoutMs;

  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    const remaining = deadline - Date.now();
    if (remaining <= 0) {
      throw new Error(`Timeout de ${Math.round(timeoutMs / 1000)}s.`);
    }
    if (current.protocol !== "http:" && current.protocol !== "https:") {
      throw new Error("Apenas http(s) é suportado.");
    }
    await assertPublicHost(current.hostname);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), remaining);
    try {
      const response = await fetch(current, {
        method: "GET",
        redirect: "manual",
        signal: controller.signal,
        cache: "no-store",
        headers: { "user-agent": "Hawkeye/1.0 (uptime monitor)" },
      });
      await response.body?.cancel().catch(() => undefined);
      if (response.status >= 300 && response.status < 400) {
        const location = response.headers.get("location");
        if (!location) return response;
        current = new URL(location, current);
        continue;
      }
      return response;
    } catch (error) {
      if (error instanceof Error && error.name === "AbortError") {
        throw new Error(`Timeout de ${Math.round(timeoutMs / 1000)}s.`);
      }
      throw error;
    } finally {
      clearTimeout(timer);
    }
  }
  throw new Error("Muitos redirecionamentos.");
}
