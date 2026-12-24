/** Shared by the scheduling form, the scheduled list and the server. */

/** The earliest a scheduled email can go, so there's time to change your mind. */
export const SCHEDULE_MIN_LEAD_MINUTES = 5;
/** The furthest ahead an email can be scheduled. */
export const SCHEDULE_MAX_DAYS = 366;

export const SCHEDULED_KIND_LABEL = {
  group: "Group email",
  direct: "Email to one person",
  reminder: "Deadline reminder",
  certificates: "Certificates email",
} as const;

export type ScheduledStatus = "scheduled" | "sending" | "sent" | "failed" | "cancelled";

/** "Thursday, 24 December 2026 at 09:00", in UK time. */
export function scheduledWhen(at: Date | string) {
  const d = new Date(at);
  const day = d.toLocaleDateString("en-GB", { timeZone: "Europe/London", weekday: "long", day: "numeric", month: "long", year: "numeric" });
  const time = d.toLocaleTimeString("en-GB", { timeZone: "Europe/London", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
  return `${day} at ${time}`;
}

/** "in 3 hours 20 minutes", "in 2 days", "5 minutes ago". */
export function relativeTo(at: Date | string, now = new Date()) {
  const ms = new Date(at).getTime() - now.getTime();
  const past = ms < 0;
  let mins = Math.round(Math.abs(ms) / 60_000);
  if (mins < 1) return past ? "just now" : "in under a minute";
  const days = Math.floor(mins / 1440);
  mins -= days * 1440;
  const hours = Math.floor(mins / 60);
  mins -= hours * 60;
  const n = (v: number, unit: string) => `${v} ${unit}${v === 1 ? "" : "s"}`;
  const parts = days >= 2 ? [n(days, "day")] : days === 1 ? [n(1, "day"), ...(hours ? [n(hours, "hour")] : [])] : hours ? [n(hours, "hour"), ...(mins ? [n(mins, "minute")] : [])] : [n(mins, "minute")];
  const text = parts.join(" ");
  return past ? `${text} ago` : `in ${text}`;
}

/** Today's date and the current time in the UK, as input values. */
export function ukNowParts(now = new Date()) {
  const parts = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/London", hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", weekday: "short" }).formatToParts(now);
  const g = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
  return { date: `${g("year")}-${g("month")}-${g("day")}`, time: `${g("hour")}:${g("minute")}`, weekday: g("weekday") };
}

/** Adds days to a YYYY-MM-DD date. */
export function addDays(date: string, days: number) {
  const [y, m, d] = date.split("-").map(Number);
  const t = new Date(Date.UTC(y, m - 1, d + days));
  return t.toISOString().slice(0, 10);
}
