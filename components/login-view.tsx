"use client";

import { useState } from "react";
import Link from "next/link";
import { LogIn } from "lucide-react";
import { useAuth } from "@/components/auth-provider";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

export function LoginView() {
  const { user, role, loading, signInWithGoogle, signOutUser } = useAuth();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function handleLogin() {
    setBusy(true);
    setError(null);
    try {
      await signInWithGoogle();
    } catch (caught) {
      setError(
        caught instanceof Error
          ? caught.message
          : "Não foi possível entrar com o Google.",
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="container flex max-w-md flex-col py-20">
      <Card>
        <CardHeader>
          <CardTitle>Entrar no Hawkeye</CardTitle>
          <CardDescription>
            Use sua conta Google. Não há cadastro de e-mail e senha.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {loading ? (
            <div className="h-9 animate-pulse rounded-md bg-muted/40" />
          ) : user ? (
            <div className="space-y-3">
              <p className="text-sm">
                Conectado como{" "}
                <span className="font-medium">{user.email}</span>
              </p>
              <div>
                <Badge variant={role === "admin" ? "default" : "secondary"}>
                  {role === "admin" ? "admin" : "usuário"}
                </Badge>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button asChild>
                  <Link href={role === "admin" ? "/admin" : "/"}>
                    Continuar
                  </Link>
                </Button>
                <Button
                  variant="outline"
                  onClick={() => void signOutUser()}
                >
                  Sair
                </Button>
              </div>
            </div>
          ) : (
            <Button
              className="w-full"
              onClick={() => void handleLogin()}
              disabled={busy}
            >
              <LogIn />
              {busy ? "Entrando…" : "Entrar com Google"}
            </Button>
          )}

          {error ? <p className="text-sm text-destructive">{error}</p> : null}

          <p className="text-xs text-muted-foreground">
            Depois de entrar, se sua conta ainda não tiver role admin, peça para
            o administrador promover no console do Firebase.
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
