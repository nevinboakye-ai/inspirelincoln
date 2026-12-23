"use client";

import Link from "next/link";
import { useDeferredValue, useMemo, useState, useTransition } from "react";
import { Ban, CheckCircle2, Download, Eye, Search, Undo2, UserCheck } from "lucide-react";
import { setCertificateOverride } from "@/app/admin/certificates/actions";
import type { CertKind } from "@/lib/certificates/kinds";
import { cn } from "@/lib/cn";

export interface BoardPerson {
  userId: string;
  /** As printed. */
  name: string;
  accountName: string | null;
  email: string | null;
  roles: string[];
  checkedInAt: string | null;
  overrideInclude: boolean | null;
  overrideNote: string | null;
  eligible: boolean;
  certs: { kind: CertKind; ref: string; serial: string | null; label: string; kicker: string; title: string | null }[];
}

type Filter = "all" | "issued" | "not_in" | "manual" | CertKind;

const FILTERS: { key: Filter; label: string }[] = [
  { key: "all", label: "Everyone" },
  { key: "issued", label: "Issued" },
  { key: "not_in", label: "Not checked in" },
  { key: "manual", label: "Changed by hand" },
  { key: "presentation", label: "Presenters" },
  { key: "award", label: "Prizes" },
  { key: "speaker", label: "Speakers" },
  { key: "workshop", label: "Workshop leads" },
  { key: "judge", label: "Judges" },
  { key: "committee", label: "Committee" },
];

const time = (iso: string) => new Date(iso).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/London" });

/**
 * Everyone who could have a certificate, checked in or not. Search and
 * filter, open anyone's certificate, and issue or hold back by hand.
 */
export function CertificateBoard({ people, released }: { people: BoardPerson[]; released: boolean }) {
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const query = useDeferredValue(q.trim().toLowerCase());

  const counts = useMemo(() => {
    const c: Partial<Record<Filter, number>> = { all: people.length };
    for (const p of people) {
      if (p.eligible) c.issued = (c.issued ?? 0) + 1;
      if (!p.checkedInAt) c.not_in = (c.not_in ?? 0) + 1;
      if (p.overrideInclude !== null) c.manual = (c.manual ?? 0) + 1;
      for (const k of new Set(p.certs.map((x) => x.kind))) c[k] = (c[k] ?? 0) + 1;
    }
    return c;
  }, [people]);

  const shown = useMemo(
    () =>
      people.filter((p) => {
        if (filter === "issued" && !p.eligible) return false;
        if (filter === "not_in" && p.checkedInAt) return false;
        if (filter === "manual" && p.overrideInclude === null) return false;
        if (!["all", "issued", "not_in", "manual"].includes(filter) && !p.certs.some((c) => c.kind === filter)) return false;
        if (!query) return true;
        return [p.name, p.accountName, p.email, ...p.certs.map((c) => c.serial), ...p.certs.map((c) => c.title)].some((v) => v?.toLowerCase().includes(query));
      }),
    [people, filter, query],
  );

  return (
    <section aria-labelledby="people-h" className="space-y-3">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h2 id="people-h" className="font-display text-xl text-ink">
          Everyone
        </h2>
        <label className="relative w-full sm:w-80">
          <span className="sr-only">Search by name, email, number or title</span>
          <Search aria-hidden className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate" />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Name, email, number or title"
            className="min-h-11 w-full rounded-xl border border-navy/15 bg-white pl-9 pr-3 text-sm text-ink focus:border-electric focus:outline-none focus:ring-2 focus:ring-electric/30"
          />
        </label>
      </div>
      <div role="group" aria-label="Show" className="flex gap-1.5 overflow-x-auto pb-1">
        {FILTERS.filter((f) => f.key === "all" || counts[f.key]).map((f) => (
          <button
            key={f.key}
            type="button"
            aria-pressed={filter === f.key}
            onClick={() => setFilter(f.key)}
            className={cn(
              "inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-full px-3 text-sm font-semibold transition-colors",
              filter === f.key ? "bg-navy text-paper" : "bg-white text-slate-700 ring-1 ring-navy/10 hover:text-ink",
            )}
          >
            {f.label} <span className={cn("tabular-nums", filter === f.key ? "text-paper/70" : "text-slate")}>{counts[f.key] ?? 0}</span>
          </button>
        ))}
      </div>

      <p className="text-sm text-slate-700" aria-live="polite">
        {shown.length === people.length ? `${people.length} people` : `${shown.length} of ${people.length} people`}
      </p>

      <ul className="space-y-2">
        {shown.slice(0, 400).map((p) => (
          <PersonRow key={p.userId} p={p} released={released} />
        ))}
      </ul>
      {shown.length > 400 && <p className="text-sm text-slate-700">Showing the first 400. Search to find someone.</p>}
      {shown.length === 0 && <p className="rounded-xl border border-dashed border-navy/15 p-6 text-center text-sm text-slate-700">Nobody matches.</p>}
    </section>
  );
}

function PersonRow({ p, released }: { p: BoardPerson; released: boolean }) {
  const [editing, setEditing] = useState(false);
  const [note, setNote] = useState(p.overrideNote ?? "");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const save = (include: boolean | null) =>
    start(async () => {
      setError(null);
      const r = await setCertificateOverride({ userId: p.userId, include, note });
      if (!r.ok) setError(r.error ?? "That didn't save.");
      else setEditing(false);
    });

  const status = p.eligible
    ? p.overrideInclude
      ? { text: "Issued by hand", tone: "bg-electric/10 text-electric-600", Icon: UserCheck }
      : { text: "Issued", tone: "bg-success/10 text-success", Icon: CheckCircle2 }
    : p.overrideInclude === false
      ? { text: "Held back", tone: "bg-danger/10 text-danger", Icon: Ban }
      : { text: "Not checked in", tone: "bg-paper-200 text-slate-700", Icon: Ban };

  return (
    <li className={cn("rounded-2xl border bg-white p-3 sm:p-4", p.eligible ? "border-navy/10" : "border-dashed border-navy/15 bg-white/70")}>
      <div className="flex flex-wrap items-start gap-x-4 gap-y-2">
        <div className="min-w-0 flex-1">
          <p className="flex flex-wrap items-center gap-2">
            <span className="font-display text-lg leading-tight text-ink">{p.name}</span>
            <span className={cn("inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-ui text-[0.68rem] font-semibold uppercase tracking-wider", status.tone)}>
              <status.Icon aria-hidden className="size-3" /> {status.text}
            </span>
          </p>
          <p className="mt-0.5 text-sm text-slate-700">
            {p.accountName && p.accountName !== p.name ? `Account: ${p.accountName} · ` : ""}
            {p.email ?? "No email"} · {p.roles.join(", ")}
            {p.checkedInAt ? ` · Checked in ${time(p.checkedInAt)}` : ""}
          </p>
          {p.overrideNote && !editing && <p className="mt-1 text-sm italic text-slate-700">Note: {p.overrideNote}</p>}
        </div>
        <button type="button" onClick={() => setEditing((v) => !v)} className="inline-flex min-h-9 items-center rounded-full px-3 text-sm font-semibold text-electric-600 hover:bg-paper" aria-expanded={editing}>
          {p.eligible ? "Hold back…" : "Issue anyway…"}
        </button>
      </div>

      <ul className="mt-3 flex flex-wrap gap-2">
        {p.certs.map((c) => (
          <li key={`${c.kind}-${c.ref}`} className="flex min-w-0 items-center gap-1 rounded-xl bg-paper py-1 pl-3 pr-1">
            <span className="min-w-0">
              <span className="block font-ui text-[0.62rem] font-semibold uppercase tracking-[0.14em] text-gold-700">{c.kicker}</span>
              <span className="block max-w-[22rem] truncate text-sm text-ink" title={c.title ?? c.label}>
                {c.title ? `“${c.title}”` : c.label}
              </span>
            </span>
            {c.serial ? (
              <>
                <Link href={`/admin/certificates/${c.serial}`} className="ml-1 inline-flex size-9 items-center justify-center rounded-lg text-navy hover:bg-white" aria-label={`Preview ${c.label} for ${p.name}`} title={c.serial}>
                  <Eye aria-hidden className="size-4" />
                </Link>
                <a href={`/certificates/${c.serial}/pdf?download=1`} className="inline-flex size-9 items-center justify-center rounded-lg text-navy hover:bg-white" aria-label={`Download ${c.label} for ${p.name} as PDF`}>
                  <Download aria-hidden className="size-4" />
                </a>
              </>
            ) : (
              <span className="px-2 text-xs text-slate">No number yet</span>
            )}
          </li>
        ))}
      </ul>

      {editing && (
        <div className="mt-3 rounded-xl border border-navy/10 bg-paper/60 p-3">
          <p className="text-sm text-slate-700">
            {p.eligible
              ? `Hold back ${p.name}'s certificates? They won't see them${released ? " any more" : ""}, and their numbers will show as withdrawn on the check page.`
              : `Issue ${p.name}'s certificates even though they weren't checked in? Use this for anyone who was there but wasn't scanned.`}
          </p>
          <label className="mt-2 block text-sm font-semibold text-ink" htmlFor={`note-${p.userId}`}>
            Note for the committee (optional)
          </label>
          <input
            id={`note-${p.userId}`}
            value={note}
            maxLength={200}
            onChange={(e) => setNote(e.target.value)}
            placeholder={p.eligible ? "Why it's held back" : "e.g. Seen at the poster session"}
            className="mt-1 min-h-11 w-full rounded-lg border border-navy/15 bg-white px-3 text-sm focus:border-electric focus:outline-none focus:ring-2 focus:ring-electric/30"
          />
          <div className="mt-3 flex flex-wrap gap-2">
            <button type="button" disabled={pending} onClick={() => save(!p.eligible)} className={cn("inline-flex min-h-10 items-center gap-1.5 rounded-xl px-4 text-sm font-semibold", p.eligible ? "border border-danger/30 bg-white text-danger" : "bg-navy text-paper")}>
              {p.eligible ? <Ban aria-hidden className="size-4" /> : <UserCheck aria-hidden className="size-4" />} {pending ? "Saving…" : p.eligible ? "Hold back" : "Issue anyway"}
            </button>
            {p.overrideInclude !== null && (
              <button type="button" disabled={pending} onClick={() => save(null)} className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-navy/15 bg-white px-4 text-sm font-semibold text-ink">
                <Undo2 aria-hidden className="size-4" /> Go by check-in
              </button>
            )}
            <button type="button" onClick={() => setEditing(false)} className="inline-flex min-h-10 items-center rounded-xl px-3 text-sm font-semibold text-slate-700">
              Cancel
            </button>
          </div>
          {error && (
            <p role="alert" className="mt-2 text-sm text-danger">
              {error}
            </p>
          )}
        </div>
      )}
    </li>
  );
}
