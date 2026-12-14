import { ApiError } from "./http";
import type { IncidentImpact, IncidentStatus, MonitorType } from "./types";

const MONITOR_TYPES: MonitorType[] = ["http", "dns", "tcp"];
const IMPACTS: IncidentImpact[] = ["minor", "major", "critical"];
const INCIDENT_STATUSES: IncidentStatus[] = [
  "investigating",
  "identified",
  "monitoring",
  "resolved",
];

function asRecord(body: unknown): Record<string, unknown> {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    throw new ApiError(400, "Corpo da requisição inválido.");
  }
  return body as Record<string, unknown>;
}

function requiredString(
  value: unknown,
  field: string,
  max = 300,
): string {
  if (typeof value !== "string" || !value.trim()) {
    throw new ApiError(400, `Campo "${field}" é obrigatório.`);
  }
  const trimmed = value.trim();
  if (trimmed.length > max) {
    throw new ApiError(400, `Campo "${field}" excede ${max} caracteres.`);
  }
  return trimmed;
}

function optionalString(value: unknown, field: string, max = 1000): string | undefined {
  if (value === undefined) return undefined;
  if (value === null) return "";
  if (typeof value !== "string") {
    throw new ApiError(400, `Campo "${field}" inválido.`);
  }
  const trimmed = value.trim();
  if (trimmed.length > max) {
    throw new ApiError(400, `Campo "${field}" excede ${max} caracteres.`);
  }
  return trimmed;
}

function enumValue<T extends string>(
  value: unknown,
  allowed: readonly T[],
  field: string,
): T {
  if (typeof value !== "string" || !allowed.includes(value as T)) {
    throw new ApiError(400, `Campo "${field}" inválido.`);
  }
  return value as T;
}

function parseDate(value: unknown, field: string): Date {
  if (typeof value !== "string" && !(value instanceof Date)) {
    throw new ApiError(400, `Campo "${field}" inválido.`);
  }
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) {
    throw new ApiError(400, `Campo "${field}" não é uma data válida.`);
  }
  return date;
}

export interface ProjectInput {
  name: string;
  url: string;
  type: MonitorType;
  port: number | null;
  description: string;
  active: boolean;
}

export function parseProjectInput(body: unknown): ProjectInput {
  const data = asRecord(body);
  const name = requiredString(data.name, "name", 80);
  const type = enumValue(data.type, MONITOR_TYPES, "type");
  const url = requiredString(data.url, "url", 500);
  const description = optionalString(data.description, "description", 200) ?? "";
  const active = data.active === undefined ? true : Boolean(data.active);

  let port: number | null = null;
  if (type === "tcp") {
    const raw = data.port === undefined || data.port === null || data.port === "" ? 443 : Number(data.port);
    if (!Number.isInteger(raw) || raw < 1 || raw > 65535) {
      throw new ApiError(400, "Porta TCP deve estar entre 1 e 65535.");
    }
    port = raw;
  }

  if (type === "http") {
    let parsed: URL;
    try {
      parsed = new URL(url);
    } catch {
      throw new ApiError(400, "URL inválida para monitor HTTP.");
    }
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      throw new ApiError(400, "Monitor HTTP aceita apenas http:// ou https://.");
    }
  } else if (/\s/.test(url) || url.includes("/")) {
    throw new ApiError(400, "Para DNS/TCP informe apenas o host, sem caminho.");
  }

  return { name, url, type, port, description, active };
}

export interface IncidentInput {
  projectId: string;
  title: string;
  description: string;
  impact: IncidentImpact;
  status: IncidentStatus;
  startedAt: Date;
  resolvedAt: Date | null;
  maintenance: boolean;
}

export function parseIncidentInput(
  body: unknown,
  options: { partial?: boolean } = {},
): Partial<IncidentInput> & { message?: string } {
  const data = asRecord(body);
  const result: Partial<IncidentInput> & { message?: string } = {};

  if (data.projectId !== undefined) {
    result.projectId = requiredString(data.projectId, "projectId", 200);
  } else if (!options.partial) {
    throw new ApiError(400, 'Campo "projectId" é obrigatório.');
  }

  if (data.title !== undefined) {
    result.title = requiredString(data.title, "title", 120);
  } else if (!options.partial) {
    throw new ApiError(400, 'Campo "title" é obrigatório.');
  }

  const description = optionalString(data.description, "description", 2000);
  if (description !== undefined) result.description = description;

  if (data.impact !== undefined) {
    result.impact = enumValue(data.impact, IMPACTS, "impact");
  } else if (!options.partial) {
    result.impact = "minor";
  }

  if (data.status !== undefined) {
    result.status = enumValue(data.status, INCIDENT_STATUSES, "status");
  }

  if (data.startedAt !== undefined) {
    result.startedAt = parseDate(data.startedAt, "startedAt");
  } else if (!options.partial) {
    result.startedAt = new Date();
  }

  if (data.resolvedAt !== undefined) {
    result.resolvedAt = data.resolvedAt ? parseDate(data.resolvedAt, "resolvedAt") : null;
  }

  if (data.maintenance !== undefined) {
    result.maintenance = Boolean(data.maintenance);
  } else if (!options.partial) {
    result.maintenance = false;
  }

  if (data.message !== undefined) {
    result.message = optionalString(data.message, "message", 1000);
  }

  if (result.resolvedAt && result.startedAt && result.resolvedAt < result.startedAt) {
    throw new ApiError(400, "Término não pode ser antes do início.");
  }

  return result;
}
