"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Eye, LogIn, LogOut, ShieldCheck } from "lucide-react";
import { useAuth } from "@/components/auth-provider";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export function SiteHeader() {
  const pathname = usePathname();
  const { user, role, loading, signOutUser } = useAuth();

  const links = [
    { href: "/", label: "Status" },
    { href: "/incidents", label: "Incidentes" },
    ...(role === "admin" ? [{ href: "/admin", label: "Admin" }] : []),
  ];

  return (
    <header className="sticky top-0 z-40 border-b bg-background/80 backdrop-blur">
      <div className="container flex h-14 items-center justify-between gap-4">
        <div className="flex items-center gap-6">
          <Link
            href="/"
            className="flex items-center gap-2 font-semibold tracking-tight"
          >
            <Eye className="h-5 w-5" />
            hawkeye
          </Link>
          <nav className="flex items-center gap-1 text-sm">
            {links.map((link) => {
              const active =
                link.href === "/"
                  ? pathname === "/"
                  : pathname.startsWith(link.href);
              return (
                <Link
                  key={link.href}
                  href={link.href}
                  className={cn(
                    "rounded-md px-2.5 py-1.5 text-muted-foreground transition-colors hover:bg-accent hover:text-foreground",
                    active && "bg-accent text-foreground",
                  )}
                >
                  {link.label}
                </Link>
              );
            })}
          </nav>
        </div>

        <div className="flex items-center gap-2">
          {loading ? null : user ? (
            <>
              <span className="hidden max-w-48 truncate text-xs text-muted-foreground sm:inline">
                {user.email}
              </span>
              {role === "admin" ? (
                <span className="inline-flex items-center gap-1 rounded-full border border-status-up/30 bg-status-up/10 px-2 py-0.5 text-[11px] font-medium text-status-up">
                  <ShieldCheck className="h-3 w-3" />
                  admin
                </span>
              ) : null}
              <Button
                variant="ghost"
                size="icon"
                title="Sair"
                aria-label="Sair"
                onClick={() => void signOutUser()}
              >
                <LogOut />
              </Button>
            </>
          ) : (
            <Button asChild variant="outline" size="sm">
              <Link href="/login">
                <LogIn />
                Entrar
              </Link>
            </Button>
          )}
        </div>
      </div>
    </header>
  );
}
