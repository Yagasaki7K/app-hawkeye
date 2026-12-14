import type { ReactNode } from "react";
import { Wrench } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { cn, formatDateTime, formatDay, formatDuration } from "@/lib/utils";
import type { IncidentDTO, IncidentImpact, IncidentStatus } from "@/lib/types";

export const INCIDENT_STATUS_LABEL: Record<IncidentStatus, string> = {
  investigating: "Investigando",
  identified: "Identificado",
  monitoring: "Monitorando",
  resolved: "Resolvido",
};

const IMPACT_LABEL: Record<IncidentImpact, string> = {
  minor: "Menor",
  major: "Maior",
  critical: "Crítico",
};

const IMPACT_CLASS: Record<IncidentImpact, string> = {
  minor: "border-blue-500/30 bg-blue-500/10 text-blue-600 dark:text-blue-400",
  major: "border-status-warning/30 bg-status-warning/10 text-status-warning",
  critical: "border-status-down/30 bg-status-down/10 text-status-down",
};

function IncidentCard({
  incident,
  action,
}: {
  incident: IncidentDTO;
  action?: ReactNode;
}) {
  return (
    <article
      id={`incident-${incident.id}`}
      className="scroll-mt-24 rounded-xl border bg-card p-5"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <h4 className="font-medium leading-tight">{incident.title}</h4>
            <Badge
              variant="outline"
              className={cn("shrink-0", IMPACT_CLASS[incident.impact])}
            >
              {IMPACT_LABEL[incident.impact]}
            </Badge>
            {incident.maintenance ? (
              <Badge variant="outline" className="gap-1">
                <Wrench className="h-3 w-3" />
                Manutenção
              </Badge>
            ) : null}
            {incident.resolvedAt ? (
              <Badge variant="secondary">Resolvido</Badge>
            ) : (
              <Badge variant="outline">
                {INCIDENT_STATUS_LABEL[incident.status]}
              </Badge>
            )}
          </div>
          <p className="text-xs text-muted-foreground">
            {incident.projectName ?? "Projeto removido"} · iniciado em{" "}
            {formatDateTime(incident.startedAt)}
            {incident.resolvedAt
              ? ` · resolvido em ${formatDateTime(incident.resolvedAt)} (${formatDuration(incident.startedAt, incident.resolvedAt)})`
              : null}
          </p>
        </div>
        {action}
      </div>

      {incident.description ? (
        <p className="mt-3 text-sm text-muted-foreground">
          {incident.description}
        </p>
      ) : null}

      {incident.updates.length > 0 ? (
        <ol className="mt-4 space-y-3 border-l pl-4">
          {incident.updates.map((update) => (
            <li key={update.id} className="relative">
              <span className="absolute -left-[21px] top-1.5 h-2 w-2 rounded-full bg-border ring-4 ring-card" />
              <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                <span className="font-medium text-foreground">
                  {INCIDENT_STATUS_LABEL[update.status]}
                </span>
                <span>{formatDateTime(update.createdAt)}</span>
              </div>
              <p className="text-sm">{update.message}</p>
            </li>
          ))}
        </ol>
      ) : null}
    </article>
  );
}

export function IncidentTimeline({
  incidents,
  emptyMessage = "Nenhum incidente registrado.",
  renderAction,
}: {
  incidents: IncidentDTO[];
  emptyMessage?: string;
  renderAction?: (incident: IncidentDTO) => ReactNode;
}) {
  if (!incidents.length) {
    return (
      <div className="rounded-xl border border-dashed p-8 text-center text-sm text-muted-foreground">
        {emptyMessage}
      </div>
    );
  }

  const groups = new Map<string, IncidentDTO[]>();
  for (const incident of incidents) {
    const key = formatDay(incident.startedAt);
    groups.set(key, [...(groups.get(key) ?? []), incident]);
  }

  return (
    <div className="space-y-8">
      {[...groups.entries()].map(([day, dayIncidents]) => (
        <section key={day}>
          <h3 className="mb-3 text-xs font-medium uppercase tracking-wide text-muted-foreground">
            {day}
          </h3>
          <div className="space-y-3">
            {dayIncidents.map((incident) => (
              <IncidentCard
                key={incident.id}
                incident={incident}
                action={renderAction?.(incident)}
              />
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}
