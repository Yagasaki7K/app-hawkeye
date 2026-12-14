"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Eye, RefreshCw } from "lucide-react";
import { IncidentTimeline } from "@/components/incident-timeline";
import { StatusBadge, StatusDot } from "@/components/status-badge";
import {
  UptimeBars,
  UptimeFooter,
  UptimeLegend,
} from "@/components/uptime-bars";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { cn, formatPercent, relativeTime } from "@/lib/utils";
import type { ProjectWithStats, StateResponse } from "@/lib/types";

const POLL_MS = 60_000;

type Overall = "up" | "down" | "maintenance" | "waiting";

function overallStatus(projects: ProjectWithStats[]): Overall {
  if (!projects.length) return "waiting";
  if (projects.some((project) => project.status === "down")) return "down";
  if (projects.some((project) => project.status === "maintenance"))
    return "maintenance";
  if (projects.every((project) => project.status === "waiting"))
    return "waiting";
  return "up";
}

const OVERALL_META: Record<
  Overall,
  { label: string; border: string; dot: string; hint: string }
> = {
  up: {
    label: "Todos os sistemas operacionais",
    border: "border-l-status-up",
    dot: "bg-status-up",
    hint: "Nenhum serviço com problema no momento.",
  },
  down: {
    label: "Um ou mais serviços com problema",
    border: "border-l-status-down",
    dot: "bg-status-down",
    hint: "Veja os detalhes abaixo ou abra os incidentes.",
  },
  maintenance: {
    label: "Manutenção em andamento",
    border: "border-l-status-warning",
    dot: "bg-status-warning",
    hint: "Há um incidente manual de manutenção aberto.",
  },
  waiting: {
    label: "Aguardando as primeiras checagens",
    border: "border-l-status-idle",
    dot: "bg-status-idle",
    hint: "Cadastre um projeto no painel admin ou aguarde a próxima checagem.",
  },
};

function ProjectCard({
  project,
  days,
}: {
  project: ProjectWithStats;
  days: string[];
}) {
  return (
    <Card>
      <CardContent className="space-y-4 p-5">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <StatusDot status={project.status} />
              <h2 className="truncate font-medium">{project.name}</h2>
              {!project.active ? (
                <Badge variant="secondary" className="shrink-0">
                  inativo
                </Badge>
              ) : null}
            </div>
            {project.description ? (
              <p className="mt-0.5 truncate text-sm text-muted-foreground">
                {project.description}
              </p>
            ) : null}
            <p className="mt-1 truncate font-mono text-[11px] text-muted-foreground">
              {project.type.toUpperCase()} · {project.url}
              {project.type === "tcp" && project.port ? `:${project.port}` : ""}
            </p>
          </div>
          <div className="shrink-0 text-right">
            <div className="text-lg font-semibold tabular-nums">
              {formatPercent(project.uptime90d)}
            </div>
            <div className="text-[11px] text-muted-foreground">90 dias</div>
          </div>
        </div>

        <div>
          <UptimeBars days={days} stats={project.stats} />
          <div className="mt-1.5">
            <UptimeFooter days={days} />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
          <StatusBadge status={project.status} />
          <span>última checagem {relativeTime(project.lastCheckedAt)}</span>
        </div>
      </CardContent>
    </Card>
  );
}

export function StatusDashboard() {
  const [state, setState] = useState<StateResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const inFlight = useRef(false);

  const runCheck = useCallback(async () => {
    if (inFlight.current) return;
    inFlight.current = true;
    setRefreshing(true);
    try {
      const response = await fetch("/api/check", {
        method: "POST",
        cache: "no-store",
      });
      const data = await response.json().catch(() => null);
      if (!response.ok) {
        throw new Error(
          (data as { error?: string } | null)?.error ?? `Erro ${response.status}`,
        );
      }
      setState(data as StateResponse);
      setError(null);
    } catch (caught) {
      setError(
        caught instanceof Error
          ? caught.message
          : "Falha ao verificar os serviços.",
      );
    } finally {
      inFlight.current = false;
      setRefreshing(false);
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void runCheck();
    const interval = setInterval(() => {
      if (document.visibilityState === "visible") void runCheck();
    }, POLL_MS);
    const onVisibility = () => {
      if (document.visibilityState === "visible") void runCheck();
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      clearInterval(interval);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [runCheck]);

  const overall = overallStatus(state?.projects ?? []);
  const meta = OVERALL_META[overall];
  const counts = {
    up: state?.projects.filter((p) => p.status === "up").length ?? 0,
    down: state?.projects.filter((p) => p.status === "down").length ?? 0,
    maintenance:
      state?.projects.filter((p) => p.status === "maintenance").length ?? 0,
    waiting: state?.projects.filter((p) => p.status === "waiting").length ?? 0,
  };

  return (
    <div className="container max-w-4xl py-10">
      <header className="mb-8 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="flex items-center gap-2 text-3xl font-semibold tracking-tight">
            <Eye className="h-7 w-7" />
            hawkeye
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Status dos serviços monitorados, atualizado a cada visita.
          </p>
        </div>
        <div className="text-right text-xs text-muted-foreground">
          <div className="inline-flex items-center gap-1.5">
            <RefreshCw
              className={cn("h-3 w-3", refreshing && "animate-spin")}
            />
            {refreshing
              ? "verificando agora…"
              : `verificado ${relativeTime(state?.checkedAt ?? null)}`}
          </div>
          <div className="mt-1">polling a cada 60s com a página aberta</div>
        </div>
      </header>

      <Card className={cn("mb-8 border-l-4", meta.border)}>
        <CardContent className="flex flex-wrap items-center justify-between gap-3 p-5">
          <div className="flex items-center gap-3">
            <span
              className={cn(
                "h-3 w-3 rounded-full",
                meta.dot,
                overall === "down" && "animate-pulse",
              )}
            />
            <div>
              <p className="font-medium">{meta.label}</p>
              <p className="text-xs text-muted-foreground">{meta.hint}</p>
            </div>
          </div>
          <div className="flex flex-wrap gap-1.5 text-[11px]">
            {counts.up > 0 ? (
              <Badge variant="outline" className="border-status-up/30 text-status-up">
                {counts.up} no ar
              </Badge>
            ) : null}
            {counts.down > 0 ? (
              <Badge variant="outline" className="border-status-down/30 text-status-down">
                {counts.down} fora
              </Badge>
            ) : null}
            {counts.maintenance > 0 ? (
              <Badge variant="outline" className="border-status-warning/30 text-status-warning">
                {counts.maintenance} manutenção
              </Badge>
            ) : null}
            {counts.waiting > 0 ? (
              <Badge variant="outline" className="text-muted-foreground">
                {counts.waiting} aguardando
              </Badge>
            ) : null}
          </div>
        </CardContent>
      </Card>

      {error ? (
        <Card className="mb-8 border-destructive/40">
          <CardContent className="space-y-3 p-5">
            <p className="text-sm font-medium text-destructive">
              Não foi possível verificar os serviços
            </p>
            <p className="text-sm text-muted-foreground">{error}</p>
            <p className="text-xs text-muted-foreground">
              Se a mensagem citar Firebase Admin, as credenciais do servidor
              ainda não foram configuradas no ambiente.
            </p>
            <Button size="sm" variant="outline" onClick={() => void runCheck()}>
              Tentar de novo
            </Button>
          </CardContent>
        </Card>
      ) : null}

      {loading && !state ? (
        <div className="grid gap-4 md:grid-cols-2">
          {[0, 1].map((key) => (
            <div key={key} className="h-56 animate-pulse rounded-xl border bg-muted/40" />
          ))}
        </div>
      ) : state?.projects.length ? (
        <>
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-lg font-semibold tracking-tight">
              Projetos monitorados
            </h2>
            <UptimeLegend />
          </div>
          <div className="grid gap-4 md:grid-cols-2">
            {state.projects.map((project) => (
              <ProjectCard
                key={project.id}
                project={project}
                days={state.days}
              />
            ))}
          </div>
        </>
      ) : (
        !error && (
          <div className="rounded-xl border border-dashed p-10 text-center text-sm text-muted-foreground">
            Nenhum projeto cadastrado ainda.
          </div>
        )
      )}

      <section className="mt-10">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-lg font-semibold tracking-tight">Incidentes</h2>
          <Button asChild variant="ghost" size="sm">
            <Link href="/incidents">ver todos</Link>
          </Button>
        </div>
        <IncidentTimeline
          incidents={(state?.incidents ?? []).slice(0, 10)}
          emptyMessage="Nenhum incidente registrado. Tudo tranquilo por aqui."
        />
      </section>
    </div>
  );
}
