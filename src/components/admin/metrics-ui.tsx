import { ArrowDownRight, ArrowUpRight } from "lucide-react";
import { cn } from "@/lib/cn";

/** Shared pieces of the metrics pages (Website metrics, Release metrics). */

export const n = (v: number) => v.toLocaleString("en-GB");
export const pct = (a: number, b: number) => (b ? Math.round((a / b) * 100) : 0);

export function Change({ now, before, days }: { now: number; before: number; days: number }) {
  if (!before) return <span className="text-xs text-slate">{now ? "No earlier data to compare" : " "}</span>;
  const c = Math.round(((now - before) / before) * 100);
  const up = c >= 0;
  // A percentage on a tiny base reads as noise ("up 4000%"), so show the earlier number instead.
  if (before < 20 || Math.abs(c) > 500)
    return <span className="text-xs text-slate">{n(before)} in the {days === 1 ? "day" : `${days} days`} before</span>;
  const Icon = up ? ArrowUpRight : ArrowDownRight;
  return (
    <span className={cn("inline-flex items-center gap-1 text-xs font-semibold", up ? "text-success" : "text-[#7a4a00]")}>
      <Icon aria-hidden className="size-3.5" />
      {up ? "Up" : "Down"} {Math.abs(c)}% <span className="font-normal text-slate">on the {days === 1 ? "day" : `${days} days`} before</span>
    </span>
  );
}

export function Tile({ label, value, children, hint }: { label: string; value: string; children?: React.ReactNode; hint?: string }) {
  return (
    <div className="rounded-xl border border-navy/10 bg-white p-4 sm:p-5">
      <p className="text-sm text-slate-700">{label}</p>
      <p className="mt-1 font-display text-4xl leading-none text-ink tabular-nums">{value}</p>
      <div className="mt-2 min-h-4">{children}</div>
      {hint && <p className="mt-1 text-xs text-slate">{hint}</p>}
    </div>
  );
}

/** Ranked list with a thin magnitude bar under each row. */
export function Ranked({ rows, unit, empty }: { rows: { key: string; label: React.ReactNode; value: number; sub?: string }[]; unit: string; empty: string }) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  if (!rows.length) return <p className="text-sm text-slate-700">{empty}</p>;
  return (
    <ol className="space-y-3">
      {rows.map((r) => (
        <li key={r.key}>
          <div className="flex items-baseline justify-between gap-3 text-sm">
            <span className="min-w-0 truncate text-ink">{r.label}</span>
            <span className="shrink-0 tabular-nums text-ink">
              <strong>{n(r.value)}</strong> <span className="sr-only">{unit}</span>
              {r.sub && <span className="ml-1 text-xs text-slate">{r.sub}</span>}
            </span>
          </div>
          <div aria-hidden className="mt-1 h-1.5 rounded-full bg-paper-200">
            <div className="h-1.5 rounded-full bg-navy" style={{ width: `${Math.max(2, (r.value / max) * 100)}%` }} />
          </div>
        </li>
      ))}
    </ol>
  );
}

