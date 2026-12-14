import type { Metadata } from "next";
import "./globals.css";
import { AuthProvider } from "@/components/auth-provider";
import { SiteHeader } from "@/components/site-header";

export const metadata: Metadata = {
  title: {
    default: "Hawkeye · status dos serviços",
    template: "%s · Hawkeye",
  },
  description:
    "Monitor de uptime com checagens HTTP, DNS e TCP e histórico de incidentes.",
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="pt-BR" className="dark">
      <body className="min-h-screen bg-background font-sans antialiased">
        <AuthProvider>
          <div className="flex min-h-screen flex-col">
            <SiteHeader />
            <main className="flex-1">{children}</main>
            <footer className="border-t py-6">
              <div className="container flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
                <span>Hawkeye · monitor de uptime</span>
                <span>HTTP · DNS · TCP</span>
              </div>
            </footer>
          </div>
        </AuthProvider>
      </body>
    </html>
  );
}
