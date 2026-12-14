import type { Metadata } from "next";
import { IncidentsView } from "@/components/incidents-view";

export const metadata: Metadata = { title: "Incidentes" };

export default function IncidentsPage() {
  return <IncidentsView />;
}
