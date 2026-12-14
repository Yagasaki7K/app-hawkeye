import { cn } from "@/lib/utils";
import type { ProjectStatus } from "@/lib/types";

const STATUS_META: Record<
  ProjectStatus,
  { label: string; dot: string; badge: string }
> = {
  up: {
    label: "No ar",
    dot: "bg-status-up",
    badge: "border-status-up/30 bg-status-up/10 text-status-up",
  },
  down: {
    label: "Fora do ar",
    dot: "bg-status-down",
    badge: "border-status-down/30 bg-status-down/10 text-status-down",
  },
  maintenance: {
    label: "Manutenção",
    dot: "bg-status-warning",
    badge: "border-status-warning/30 bg-status-warning/10 text-status-warning",
  },
  waiting: {
    label: "Aguardando",
    dot: "bg-status-idle",
    badge: "border-status-idle/30 bg-status-idle/10 text-status-idle",
  },
};

export function statusLabel(status: ProjectStatus): string {
  return STATUS_META[status]?.label ?? status;
}

export function StatusDot({
  status,
  className,
}: {
  status: ProjectStatus;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-block h-2 w-2 shrink-0 rounded-full",
        STATUS_META[status]?.dot ?? "bg-status-idle",
        status === "down" && "animate-pulse",
        className,
      )}
      aria-hidden
    />
  );
}

export function StatusBadge({ status }: { status: ProjectStatus }) {
  const meta = STATUS_META[status] ?? STATUS_META.waiting;
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium",
        meta.badge,
      )}
    >
      <StatusDot status={status} />
      {meta.label}
    </span>
  );
}
