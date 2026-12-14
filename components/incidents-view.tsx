"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Pencil, Plus } from "lucide-react";
import { useAuth } from "@/components/auth-provider";
import { IncidentDialog } from "@/components/incident-dialog";
import { IncidentTimeline } from "@/components/incident-timeline";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { apiFetch } from "@/lib/api-client";
import type { IncidentDTO, StateResponse } from "@/lib/types";

export function IncidentsView() {
  const { user, role, loading: authLoading } = useAuth();
  const [state, setState] = useState<StateResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<IncidentDTO | null>(null);

  const load = useCallback(async () => {
    try {
      setState(await apiFetch<StateResponse>("/api/state"));
      setError(null);
    } catch (caught) {
      setError(
        caught instanceof Error ? caught.message : "Falha ao carregar incidentes.",
      );
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const isAdmin = role === "admin";

  return (
    <div className="container max-w-4xl py-10">
      <div className="mb-8 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Incidentes</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Histórico de quedas automáticas e incidentes manuais.
          </p>
        </div>
        {authLoading ? null : isAdmin ? (
          <Button
            onClick={() => {
              setEditing(null);
              setDialogOpen(true);
            }}
          >
            <Plus />
            Novo incidente
          </Button>
        ) : user ? (
          <Badge variant="secondary">somente leitura</Badge>
        ) : (
          <Button asChild variant="outline">
            <Link href="/login">Entrar para gerenciar</Link>
          </Button>
        )}
      </div>

      {error ? (
        <div className="mb-6 rounded-xl border border-destructive/40 p-5 text-sm">
          <p className="font-medium text-destructive">
            Não foi possível carregar os incidentes
          </p>
          <p className="mt-1 text-muted-foreground">{error}</p>
        </div>
      ) : null}

      {!state && !error ? (
        <div className="space-y-3">
          {[0, 1, 2].map((key) => (
            <div key={key} className="h-28 animate-pulse rounded-xl border bg-muted/40" />
          ))}
        </div>
      ) : (
        <IncidentTimeline
          incidents={state?.incidents ?? []}
          renderAction={
            isAdmin
              ? (incident) => (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      setEditing(incident);
                      setDialogOpen(true);
                    }}
                  >
                    <Pencil />
                    Editar
                  </Button>
                )
              : undefined
          }
        />
      )}

      <IncidentDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        projects={state?.projects ?? []}
        incident={editing}
        onSaved={load}
      />
    </div>
  );
}
