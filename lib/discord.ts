import type { IncidentImpact } from "./types";

const COLORS = {
  red: 0xdc2626,
  green: 0x16a34a,
  amber: 0xd97706,
  gray: 0x6b7280,
} as const;

const IMPACT_COLORS: Record<IncidentImpact, number> = {
  minor: 0x3b82f6,
  major: 0xd97706,
  critical: 0xdc2626,
};

const IMPACT_LABELS: Record<IncidentImpact, string> = {
  minor: "Menor",
  major: "Maior",
  critical: "Crítico",
};

export interface DiscordIncidentNotice {
  event: "created" | "recovered" | "resolved" | "status";
  incidentId: string;
  projectName: string;
  title: string;
  description?: string;
  impact?: IncidentImpact;
  source?: "auto" | "manual";
  statusLabel?: string;
  maintenance?: boolean;
  startedAt: Date;
  endedAt?: Date | null;
}

function colorFor(notice: DiscordIncidentNotice): number {
  if (notice.event === "recovered" || notice.event === "resolved") {
    return COLORS.green;
  }
  if (notice.event === "created" && notice.source === "auto") {
    return COLORS.red;
  }
  if (notice.maintenance) return COLORS.amber;
  return IMPACT_COLORS[notice.impact ?? "major"];
}

function statusLabel(notice: DiscordIncidentNotice): string {
  if (notice.statusLabel) return notice.statusLabel;
  if (notice.event === "recovered") return "Voltou ao ar";
  if (notice.event === "resolved") return "Resolvido";
  if (notice.maintenance) return "Manutenção";
  if (notice.source === "auto") return "Fora do ar";
  return `Impacto ${IMPACT_LABELS[notice.impact ?? "major"].toLowerCase()}`;
}

function siteUrl(path: string): string | null {
  const base =
    process.env.NEXT_PUBLIC_SITE_URL ||
    (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : "");
  return base ? `${base.replace(/\/$/, "")}${path}` : null;
}

function durationLabel(start: Date, end: Date): string {
  const minutes = Math.max(0, Math.round((end.getTime() - start.getTime()) / 60_000));
  const days = Math.floor(minutes / 1440);
  const hours = Math.floor((minutes % 1440) / 60);
  const rest = minutes % 60;
  if (days > 0) return `${days}d ${hours}h`;
  if (hours > 0) return `${hours}h ${rest}min`;
  return `${rest}min`;
}

/**
 * Sends the Discord embed. Never throws: a Discord failure must not break a
 * check or an incident write.
 */
export async function sendDiscordIncidentNotice(
  notice: DiscordIncidentNotice,
): Promise<void> {
  const webhook = process.env.DISCORD_WEBHOOK_URL;
  if (!webhook) return;

  try {
    const link = siteUrl(`/incidents#incident-${notice.incidentId}`);
    const fields: { name: string; value: string; inline?: boolean }[] = [
      { name: "Projeto", value: notice.projectName, inline: true },
      { name: "Status", value: statusLabel(notice), inline: true },
      {
        name: "Início",
        value: `<t:${Math.floor(notice.startedAt.getTime() / 1000)}:f>`,
        inline: true,
      },
    ];
    if (notice.endedAt) {
      fields.push({
        name: "Término",
        value: `<t:${Math.floor(notice.endedAt.getTime() / 1000)}:f>`,
        inline: true,
      });
      fields.push({
        name: "Duração",
        value: durationLabel(notice.startedAt, notice.endedAt),
        inline: true,
      });
    }

    const embed: Record<string, unknown> = {
      title: notice.title.slice(0, 256),
      color: colorFor(notice),
      fields,
      footer: { text: "Hawkeye • monitor de uptime" },
      timestamp: new Date().toISOString(),
    };
    if (notice.description) {
      embed.description = notice.description.slice(0, 600);
    }
    if (link) embed.url = link;

    const response = await fetch(webhook, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ username: "Hawkeye", embeds: [embed] }),
      signal: AbortSignal.timeout(5000),
    });
    if (!response.ok) {
      console.error(`[discord] webhook respondeu ${response.status}`);
    }
  } catch (error) {
    console.error("[discord] falha ao enviar embed:", error);
  }
}
