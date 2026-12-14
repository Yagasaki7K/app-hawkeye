const TIME_ZONE = process.env.HAWKEYE_TIMEZONE || "America/Sao_Paulo";

const dayFormatter = new Intl.DateTimeFormat("en-CA", {
  timeZone: TIME_ZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

/** YYYY-MM-DD in the configured timezone. */
export function dayKey(date: Date): string {
  return dayFormatter.format(date);
}

/** The last N day keys, oldest first, ending with today. */
export function lastNDays(n: number, now = new Date()): string[] {
  const days: string[] = [];
  for (let i = n - 1; i >= 0; i--) {
    const d = new Date(now);
    d.setUTCDate(d.getUTCDate() - i);
    days.push(dayKey(d));
  }
  return days;
}
