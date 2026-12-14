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
import type { MonitorType, ProjectDTO } from "@/lib/types";

const selectClass =
  "flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring";

interface FormState {
  name: string;
  type: MonitorType;
  url: string;
  port: string;
  description: string;
  active: boolean;
}

const EMPTY: FormState = {
  name: "",
  type: "http",
  url: "",
  port: "443",
  description: "",
  active: true,
};

export function ProjectDialog({
  open,
  onOpenChange,
  project,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  project?: ProjectDTO | null;
  onSaved: () => void | Promise<void>;
}) {
  const editing = Boolean(project);
  const [form, setForm] = useState<FormState>(EMPTY);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setError(null);
    if (project) {
      setForm({
        name: project.name,
        type: project.type,
        url: project.url,
        port: project.port ? String(project.port) : "443",
        description: project.description,
        active: project.active,
      });
    } else {
      setForm(EMPTY);
    }
  }, [open, project]);

  function set<K extends keyof FormState>(key: K, value: FormState[K]) {
    setForm((current) => ({ ...current, [key]: value }));
  }

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const payload = {
        name: form.name,
        type: form.type,
        url: form.url,
        port: form.type === "tcp" ? Number(form.port) : null,
        description: form.description,
        active: form.active,
      };
      if (project) {
        await apiFetch(`/api/projects/${project.id}`, {
          method: "PATCH",
          body: JSON.stringify(payload),
        });
      } else {
        await apiFetch("/api/projects", {
          method: "POST",
          body: JSON.stringify(payload),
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
          <DialogTitle>{editing ? "Editar projeto" : "Novo projeto"}</DialogTitle>
          <DialogDescription>
            HTTP verifica o status da URL; DNS verifica se o hostname resolve;
            TCP tenta abrir conexão no host e porta.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="project-name">Nome</Label>
            <Input
              id="project-name"
              value={form.name}
              maxLength={80}
              placeholder="Ex.: meu site"
              onChange={(event) => set("name", event.target.value)}
              required
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="project-type">Tipo</Label>
              <select
                id="project-type"
                className={selectClass}
                value={form.type}
                onChange={(event) => set("type", event.target.value as MonitorType)}
              >
                <option value="http">HTTP</option>
                <option value="dns">DNS</option>
                <option value="tcp">TCP</option>
              </select>
            </div>
            {form.type === "tcp" ? (
              <div className="space-y-1.5">
                <Label htmlFor="project-port">Porta</Label>
                <Input
                  id="project-port"
                  type="number"
                  min={1}
                  max={65535}
                  value={form.port}
                  onChange={(event) => set("port", event.target.value)}
                />
              </div>
            ) : (
              <div className="space-y-1.5">
                <Label htmlFor="project-description">Descrição curta</Label>
                <Input
                  id="project-description"
                  value={form.description}
                  maxLength={200}
                  placeholder="Ex.: site institucional"
                  onChange={(event) => set("description", event.target.value)}
                />
              </div>
            )}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="project-url">
              {form.type === "http"
                ? "URL"
                : form.type === "dns"
                  ? "Hostname"
                  : "Host"}
            </Label>
            <Input
              id="project-url"
              value={form.url}
              maxLength={500}
              placeholder={
                form.type === "http"
                  ? "https://exemplo.com"
                  : form.type === "dns"
                    ? "exemplo.com"
                    : "exemplo.com"
              }
              onChange={(event) => set("url", event.target.value)}
              required
            />
          </div>

          {form.type === "tcp" ? (
            <div className="space-y-1.5">
              <Label htmlFor="project-description">Descrição curta</Label>
              <Textarea
                id="project-description"
                value={form.description}
                maxLength={200}
                placeholder="Ex.: banco de dados"
                onChange={(event) => set("description", event.target.value)}
              />
            </div>
          ) : null}

          <div className="flex items-center justify-between rounded-md border px-3 py-2">
            <div>
              <Label htmlFor="project-active">Ativo</Label>
              <p className="text-xs text-muted-foreground">
                Projetos inativos não são checados.
              </p>
            </div>
            <Switch
              id="project-active"
              checked={form.active}
              onCheckedChange={(checked) => set("active", checked)}
            />
          </div>

          {error ? <p className="text-sm text-destructive">{error}</p> : null}

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
            >
              Cancelar
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? "Salvando…" : editing ? "Salvar" : "Criar projeto"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
