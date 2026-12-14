import { cn, formatPercent } from "@/lib/utils";
import type { DailyStat } from "@/lib/types";

function barColor(stat: DailyStat | undefined): string {
  if (!stat) return "bg-status-idle/25";
  const total = stat.ups + stat.downs;
  if (total === 0) return "bg-status-idle/25";
  const ratio = stat.ups / total;
  if (ratio >= 0.99) return "bg-status-up";
  if (ratio >= 0.5) return "bg-status-warning";
  return "bg-status-down";
}

export function UptimeBars({
  days,
  stats,
}: {
  days: string[];
  stats: DailyStat[];
}) {
  const byDate = new Map(stats.map((stat) => [stat.date, stat]));

  return (
    <div className="flex h-9 w-full items-end gap-[2px]">
      {days.map((day) => {
        const stat = byDate.get(day);
        const total = stat ? stat.ups + stat.downs : 0;
        const ratio = stat && total > 0 ? stat.ups / total : null;
        const label = stat
          ? `${day}: ${formatPercent(ratio)} (${stat.checks} checagens)`
          : `${day}: sem dados`;
        return (
          <div
            key={day}
            title={label}
            className={cn(
              "h-full flex-1 rounded-[2px] transition-opacity hover:opacity-70",
              barColor(stat),
            )}
          />
        );
      })}
    </div>
  );
}

export function UptimeLegend() {
  const items = [
    { className: "bg-status-up", label: "no ar" },
    { className: "bg-status-warning", label: "parcial" },
    { className: "bg-status-down", label: "queda" },
    { className: "bg-status-idle/25", label: "sem dados" },
  ];
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-muted-foreground">
      {items.map((item) => (
        <span key={item.label} className="inline-flex items-center gap-1.5">
          <span className={cn("h-2 w-2 rounded-[2px]", item.className)} />
          {item.label}
        </span>
      ))}
    </div>
  );
}

export function UptimeFooter({ days }: { days: string[] }) {
  return (
    <div className="flex items-center justify-between text-[11px] text-muted-foreground">
      <span>90 dias atrás</span>
      <span>hoje</span>
    </div>
  );
}
