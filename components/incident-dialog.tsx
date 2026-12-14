"use client";

import { useEffect, useState } from "react";
import { apiFetch } from "@/lib/api-client";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import type {
  IncidentDTO,
  IncidentImpact,
  IncidentStatus,
} from "@/lib/types";

function toLocalInput(iso: string | null | undefined): string {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60_000);
  return local.toISOString().slice(0, 16);
}

function fromLocalInput(value: string): string | null {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

const selectClass =
  "flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50";

interface FormState {
  projectId: string;
  title: string;
  description: string;
  impact: IncidentImpact;
  status: IncidentStatus;
  startedAt: string;
  resolvedAt: string;
  maintenance: boolean;
  message: string;
}

export function IncidentDialog({
  open,
  onOpenChange,
  projects,
  incident,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  projects: { id: string; name: string }[];
  incident?: IncidentDTO | null;
  onSaved: () => void | Promise<void>;
}) {
  const editing = Boolean(incident);
  const [form, setForm] = useState<FormState>({
    projectId: "",
    title: "",
    description: "",
    impact: "minor",
    status: "investigating",
    startedAt: "",
    resolvedAt: "",
    maintenance: false,
    message: "",
  });
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setError(null);
    if (incident) {
      setForm({
        projectId: incident.projectId,
        title: incident.title,
        description: incident.description,
        impact: incident.impact,
        status: incident.status,
        startedAt: toLocalInput(incident.startedAt),
        resolvedAt: toLocalInput(incident.resolvedAt),
        maintenance: incident.maintenance,
        message: "",
      });
    } else {
      setForm({
        projectId: projects[0]?.id ?? "",
        title: "",
        description: "",
        impact: "minor",
        status: "investigating",
        startedAt: toLocalInput(new Date().toISOString()),
        resolvedAt: "",
        maintenance: false,
        message: "",
      });
    }
  }, [open, incident, projects]);

  function set<K extends keyof FormState>(key: K, value: FormState[K]) {
    setForm((current) => ({ ...current, [key]: value }));
  }

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    setSaving(true);
    setError(null);
    try {
      if (incident) {
        await apiFetch(`/api/incidents/${incident.id}`, {
          method: "PATCH",
          body: JSON.stringify({
            title: form.title,
            description: form.description,
            impact: form.impact,
            status: form.status,
            startedAt: fromLocalInput(form.startedAt) ?? undefined,
            resolvedAt: fromLocalInput(form.resolvedAt),
            maintenance: form.maintenance,
            ...(form.message ? { message: form.message } : {}),
          }),
        });
      } else {
        await apiFetch("/api/incidents", {
          method: "POST",
          body: JSON.stringify({
            projectId: form.projectId,
            title: form.title,
            description: form.description,
            impact: form.impact,
            status: form.status,
            startedAt: fromLocalInput(form.startedAt) ?? new Date().toISOString(),
            resolvedAt: fromLocalInput(form.resolvedAt),
            maintenance: form.maintenance,
          }),
        });
      }
      await onSaved();
      onOpenChange(false);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Falha ao salvar.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>
            {editing ? "Editar incidente" : "Novo incidente"}
          </DialogTitle>
          <DialogDescription>
            {editing
              ? "Preencha o término para resolver. O projeto volta ao normal quando não houver incidente aberto."
              : "Use manutenção para deixar o projeto em âmbar em vez de vermelho."}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="incident-project">Projeto</Label>
            <select
              id="incident-project"
              className={selectClass}
              value={form.projectId}
              disabled={editing}
              onChange={(event) => set("projectId", event.target.value)}
              required
            >
              {projects.map((project) => (
                <option key={project.id} value={project.id}>
                  {project.name}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="incident-title">Título</Label>
            <Input
              id="incident-title"
              value={form.title}
              maxLength={120}
              placeholder="Ex.: página fora do ar por erro na build"
              onChange={(event) => set("title", event.target.value)}
              required
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="incident-description">Descrição</Label>
            <Textarea
              id="incident-description"
              value={form.description}
              maxLength={2000}
              placeholder="O que aconteceu, o que já se sabe, próximos passos…"
              onChange={(event) => set("description", event.target.value)}
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="incident-impact">Impacto</Label>
              <select
                id="incident-impact"
                className={selectClass}
                value={form.impact}
                onChange={(event) =>
                  set("impact", event.target.value as IncidentImpact)
                }
              >
                <option value="minor">Menor</option>
                <option value="major">Maior</option>
                <option value="critical">Crítico</option>
              </select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="incident-status">Status</Label>
              <select
                id="incident-status"
                className={selectClass}
                value={form.status}
                onChange={(event) =>
                  set("status", event.target.value as IncidentStatus)
                }
              >
                <option value="investigating">Investigando</option>
                <option value="identified">Identificado</option>
                <option value="monitoring">Monitorando</option>
                <option value="resolved">Resolvido</option>
              </select>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="incident-start">Início</Label>
              <Input
                id="incident-start"
                type="datetime-local"
                value={form.startedAt}
                onChange={(event) => set("startedAt", event.target.value)}
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="incident-end">Término (opcional)</Label>
              <Input
                id="incident-end"
                type="datetime-local"
                value={form.resolvedAt}
                onChange={(event) => set("resolvedAt", event.target.value)}
              />
            </div>
          </div>

          <div className="flex items-center justify-between rounded-md border px-3 py-2">
            <div>
              <Label htmlFor="incident-maintenance">Manutenção</Label>
              <p className="text-xs text-muted-foreground">
                Marca o projeto como manutenção (âmbar) enquanto estiver aberto.
              </p>
            </div>
            <Switch
              id="incident-maintenance"
              checked={form.maintenance}
              onCheckedChange={(checked) => set("maintenance", checked)}
            />
          </div>

          {editing ? (
            <div className="space-y-1.5">
              <Label htmlFor="incident-message">Atualização (opcional)</Label>
              <Textarea
                id="incident-message"
                value={form.message}
                maxLength={1000}
                placeholder="Adiciona uma entrada na linha do tempo do incidente."
                onChange={(event) => set("message", event.target.value)}
              />
            </div>
          ) : null}

          {error ? (
            <p className="text-sm text-destructive">{error}</p>
          ) : null}

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
            >
              Cancelar
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? "Salvando…" : editing ? "Salvar" : "Criar incidente"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
