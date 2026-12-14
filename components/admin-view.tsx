"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { LogIn, Pencil, Plus, Power, Trash2 } from "lucide-react";
import { useAuth } from "@/components/auth-provider";
import { ProjectDialog } from "@/components/project-dialog";
import { StatusBadge, StatusDot } from "@/components/status-badge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { apiFetch } from "@/lib/api-client";
import type { ProjectDTO, StateResponse } from "@/lib/types";

function Gate({
  title,
  description,
  children,
}: {
  title: string;
  description: string;
  children?: React.ReactNode;
}) {
  return (
    <div className="container max-w-xl py-16">
      <Card>
        <CardHeader>
          <CardTitle>{title}</CardTitle>
          <CardDescription>{description}</CardDescription>
        </CardHeader>
        {children ? <CardContent>{children}</CardContent> : null}
      </Card>
    </div>
  );
}

export function AdminView() {
  const { user, role, loading } = useAuth();
  const [state, setState] = useState<StateResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<ProjectDTO | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setState(await apiFetch<StateResponse>("/api/state"));
      setError(null);
    } catch (caught) {
      setError(
        caught instanceof Error ? caught.message : "Falha ao carregar projetos.",
      );
    }
  }, []);

  useEffect(() => {
    if (role === "admin") void load();
  }, [role, load]);

  async function toggleActive(project: ProjectDTO) {
    setBusyId(project.id);
    setError(null);
    try {
      await apiFetch(`/api/projects/${project.id}`, {
        method: "PATCH",
        body: JSON.stringify({
          name: project.name,
          type: project.type,
          url: project.url,
          port: project.port,
          description: project.description,
          active: !project.active,
        }),
      });
      await load();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Falha ao atualizar.");
    } finally {
      setBusyId(null);
    }
  }

  async function removeProject(project: ProjectDTO) {
    if (
      !window.confirm(
        `Excluir "${project.name}"? As estatísticas diárias serão apagadas; os incidentes ficam como histórico.`,
      )
    ) {
      return;
    }
    setBusyId(project.id);
    setError(null);
    try {
      await apiFetch(`/api/projects/${project.id}`, { method: "DELETE" });
      await load();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Falha ao excluir.");
    } finally {
      setBusyId(null);
    }
  }

  if (loading) {
    return (
      <div className="container max-w-4xl py-10">
        <div className="h-40 animate-pulse rounded-xl border bg-muted/40" />
      </div>
    );
  }

  if (!user) {
    return (
      <Gate
        title="Acesso restrito"
        description="Entre com sua conta Google para gerenciar os projetos monitorados."
      >
        <Button asChild>
          <Link href="/login">
            <LogIn />
            Entrar
          </Link>
        </Button>
      </Gate>
    );
  }

  if (role !== "admin") {
    return (
      <Gate
        title="Sem permissão de admin"
        description={`A conta ${user.email ?? ""} está autenticada, mas não tem role admin. Peça para o administrador promover a conta no console do Firebase (users/{uid}.role = "admin").`}
      />
    );
  }

  return (
    <div className="container max-w-4xl space-y-6 py-10">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Admin</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Cadastro dos projetos e monitores checados pelo Hawkeye.
          </p>
        </div>
        <Button
          onClick={() => {
            setEditing(null);
            setDialogOpen(true);
          }}
        >
          <Plus />
          Novo projeto
        </Button>
      </div>

      {error ? (
        <div className="rounded-xl border border-destructive/40 p-4 text-sm">
          <p className="font-medium text-destructive">Algo deu errado</p>
          <p className="mt-1 text-muted-foreground">{error}</p>
        </div>
      ) : null}

      <Card>
        <CardHeader>
          <CardTitle className="text-base">
            Projetos ({state?.projects.length ?? 0})
          </CardTitle>
          <CardDescription>
            A checagem roda quando alguém visita a página de status e no cron
            diário da Vercel.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {!state ? (
            <div className="h-24 animate-pulse rounded-md bg-muted/40" />
          ) : state.projects.length === 0 ? (
            <p className="py-6 text-center text-sm text-muted-foreground">
              Nenhum projeto cadastrado. Crie o primeiro em “Novo projeto”.
            </p>
          ) : (
            <div className="divide-y">
              {state.projects.map((project) => (
                <div
                  key={project.id}
                  className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <StatusDot status={project.status} />
                      <span className="truncate font-medium">
                        {project.name}
                      </span>
                      <StatusBadge status={project.status} />
                      {!project.active ? (
                        <Badge variant="secondary">inativo</Badge>
                      ) : null}
                    </div>
                    <p className="mt-0.5 truncate font-mono text-[11px] text-muted-foreground">
                      {project.type.toUpperCase()} · {project.url}
                      {project.type === "tcp" && project.port
                        ? `:${project.port}`
                        : ""}
                    </p>
                  </div>
                  <div className="flex items-center gap-1">
                    <Button
                      size="icon"
                      variant="ghost"
                      title="Editar"
                      aria-label="Editar"
                      onClick={() => {
                        setEditing(project);
                        setDialogOpen(true);
                      }}
                    >
                      <Pencil />
                    </Button>
                    <Button
                      size="icon"
                      variant="ghost"
                      title={project.active ? "Desativar" : "Ativar"}
                      aria-label={project.active ? "Desativar" : "Ativar"}
                      disabled={busyId === project.id}
                      onClick={() => void toggleActive(project)}
                    >
                      <Power />
                    </Button>
                    <Button
                      size="icon"
                      variant="ghost"
                      className="text-destructive"
                      title="Excluir"
                      aria-label="Excluir"
                      disabled={busyId === project.id}
                      onClick={() => void removeProject(project)}
                    >
                      <Trash2 />
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Usuários e permissões</CardTitle>
          <CardDescription>
            Não existe tela de gestão de roles, por decisão do projeto.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-2 text-sm text-muted-foreground">
          <p>
            Para promover alguém a admin, edite o campo{" "}
            <code className="rounded bg-muted px-1 py-0.5">role</code> para{" "}
            <code className="rounded bg-muted px-1 py-0.5">admin</code> no
            documento <code className="rounded bg-muted px-1 py-0.5">users/&lt;uid&gt;</code>{" "}
            no console do Firebase. A mudança passa a valer sem novo deploy.
          </p>
          <p>
            O backend confere o token do Google e a role no banco em toda
            escrita. Esconder botões no front não é a proteção.
          </p>
        </CardContent>
      </Card>

      <ProjectDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        project={editing}
        onSaved={load}
      />
    </div>
  );
}
