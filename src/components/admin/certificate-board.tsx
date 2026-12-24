"use client";

import Link from "next/link";
import { useDeferredValue, useMemo, useState, useTransition } from "react";
import { Award, Ban, CheckCircle2, Download, Eye, Search, Undo2, UserCheck } from "lucide-react";
import { setCertificateEmail, setCertificateOverride, setCertificateRecognition } from "@/app/admin/certificates/actions";
import type { CertKind } from "@/lib/certificates/kinds";
import { cn } from "@/lib/cn";

export interface BoardPerson {
  /** Who it's for: an account, or someone known only from the website. */
  holder: string;
  userId: string | null;
  /** As printed. */
  name: string;
  accountName: string | null;
  email: string | null;
  roles: string[];
  checkedInAt: string | null;
  overrideInclude: boolean | null;
  overrideNote: string | null;
  overrideName: string | null;
  overridePositions: string[] | null;
  /** Special recognition the committee wrote: the certificate's sentence and the email's paragraph. */
  recognition: { text: string | null; email: string | null };
  /** On the supporting committee without a team recorded, so the certificate can't name one. */
  noTeam: boolean;
  /** Only delegates and presenters need to have been checked in. */
  needsCheckIn: boolean;
  eligible: boolean;
  /** Every part they played. */
  kinds: CertKind[];
  /** Committee positions as printed. */
  positions: string[];
  serial: string | null;
  label: string;
  kicker: string;
  /** The title printed on it, if any. */
  title: string | null;
}

type Filter = "all" | "issued" | "not_in" | "manual" | "no_account" | "no_team" | CertKind;

const FILTERS: { key: Filter; label: string }[] = [
  { key: "all", label: "Everyone" },
  { key: "issued", label: "Issued" },
  { key: "not_in", label: "Not checked in" },
  { key: "manual", label: "Changed by hand" },
  { key: "no_account", label: "No account" },
  { key: "no_team", label: "No team recorded" },
  { key: "presentation", label: "Presenters" },
  { key: "award", label: "Prizes" },
  { key: "speaker", label: "Speakers" },
  { key: "workshop", label: "Workshop leads" },
  { key: "judge", label: "Judges" },
  { key: "committee", label: "Committee" },
];

const manual = (p: BoardPerson) => p.overrideInclude !== null || p.overrideName !== null || p.overridePositions !== null || Boolean(p.recognition.text || p.recognition.email);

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
      if (p.needsCheckIn && !p.checkedInAt) c.not_in = (c.not_in ?? 0) + 1;
      if (manual(p)) c.manual = (c.manual ?? 0) + 1;
      if (!p.userId) c.no_account = (c.no_account ?? 0) + 1;
      if (p.noTeam) c.no_team = (c.no_team ?? 0) + 1;
      for (const k of new Set(p.kinds)) c[k] = (c[k] ?? 0) + 1;
    }
    return c;
  }, [people]);

  const shown = useMemo(
    () =>
      people.filter((p) => {
        if (filter === "issued" && !p.eligible) return false;
        if (filter === "not_in" && (!p.needsCheckIn || p.checkedInAt)) return false;
        if (filter === "manual" && !manual(p)) return false;
        if (filter === "no_account" && p.userId) return false;
        if (filter === "no_team" && !p.noTeam) return false;
        if (!["all", "issued", "not_in", "manual", "no_account", "no_team"].includes(filter) && !p.kinds.includes(filter as CertKind)) return false;
        if (!query) return true;
        return [p.name, p.accountName, p.email, p.serial, p.title, p.kicker].some((v) => v?.toLowerCase().includes(query));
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
          <PersonRow key={p.holder} p={p} released={released} />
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
  const [name, setName] = useState(p.overrideName ?? (p.userId ? "" : p.name));
  const [positions, setPositions] = useState((p.overridePositions ?? p.positions).join(", "));
  const [email, setEmail] = useState(p.email ?? "");
  const [recText, setRecText] = useState(p.recognition.text ?? "");
  const [recEmail, setRecEmail] = useState(p.recognition.email ?? "");
  const [recOpen, setRecOpen] = useState(Boolean(p.recognition.text || p.recognition.email));
  const recChanged = recText.trim() !== (p.recognition.text ?? "") || recEmail.trim() !== (p.recognition.email ?? "");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const committee = p.kinds.includes("committee");
  const noAccount = !p.userId;

  const save = (include: boolean | null) =>
    start(async () => {
      setError(null);
      const list = committee ? positions.split(",").map((x) => x.trim()).filter(Boolean) : [];
      if (recChanged) {
        const r = await setCertificateRecognition({ holder: p.holder, text: recText, email: recEmail });
        if (!r.ok) return setError(r.error ?? "That didn't save.");
      }
      if (noAccount && email.trim().toLowerCase() !== (p.email ?? "")) {
        const e = await setCertificateEmail({ holder: p.holder, email });
        if (!e.ok) return setError(e.error ?? "That didn't save.");
      }
      const r = await setCertificateOverride({
        holder: p.holder,
        include,
        note,
        name: noAccount && name.trim() !== p.name ? name : (p.overrideName ?? ""),
        // Only kept when it differs from what their profile already says.
        positions: committee && (p.overridePositions !== null || list.join("|") !== p.positions.join("|")) ? list : null,
      });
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
            {(p.recognition.text || p.recognition.email) && (
              <span className="inline-flex items-center gap-1 rounded-full bg-gold/15 px-2 py-0.5 font-ui text-[0.68rem] font-semibold uppercase tracking-wider text-gold-700">
                <Award aria-hidden className="size-3" /> Special recognition
              </span>
            )}
            {p.noTeam && (
              <span className="rounded-full bg-danger/10 px-2 py-0.5 font-ui text-[0.68rem] font-semibold uppercase tracking-wider text-danger" title="Their certificate says Supporting Committee without a team. Set their team (Academic, Publicity, Finance or Logistics) on their account.">
                No team recorded
              </span>
            )}
            {noAccount && <span className="rounded-full bg-gold/15 px-2 py-0.5 font-ui text-[0.68rem] font-semibold uppercase tracking-wider text-gold-700">No account · from the website</span>}
          </p>
          <p className="mt-0.5 text-sm text-slate-700">
            {noAccount
              ? p.email
                ? `${p.email} · Gets the certificate email, with their certificate attached`
                : "No email address yet. Add one with Change… so the certificate email reaches them, or download theirs here."
              : (
                  <>
                    {p.accountName && p.accountName !== p.name ? `Account: ${p.accountName} · ` : ""}
                    {p.email ?? "No email"} · {p.roles.join(", ")}
                    {p.checkedInAt ? ` · Checked in ${time(p.checkedInAt)}` : p.needsCheckIn ? "" : " · No check-in needed"}
                  </>
                )}
          </p>
          {p.overrideNote && !editing && <p className="mt-1 text-sm italic text-slate-700">Note: {p.overrideNote}</p>}
        </div>
        <button type="button" onClick={() => setEditing((v) => !v)} className="inline-flex min-h-9 items-center rounded-full px-3 text-sm font-semibold text-electric-600 hover:bg-paper" aria-expanded={editing}>
          Change…
        </button>
      </div>

      <div className="mt-3 flex min-w-0 max-w-full items-center gap-1 rounded-xl bg-paper py-1 pl-3 pr-1 sm:inline-flex">
        <span className="min-w-0 flex-1">
          <span className="block font-ui text-[0.62rem] font-semibold uppercase tracking-[0.14em] text-gold-700">{p.kicker}</span>
          <span className="block max-w-[32rem] truncate text-sm text-ink" title={p.title ?? p.label}>
            {p.label}
            {p.title ? `: “${p.title}”` : ""}
          </span>
        </span>
        {p.serial ? (
          <>
            <Link href={`/admin/certificates/${p.serial}`} className="ml-1 inline-flex size-9 shrink-0 items-center justify-center rounded-lg text-navy hover:bg-white" aria-label={`Preview the certificate for ${p.name}`} title={p.serial}>
              <Eye aria-hidden className="size-4" />
            </Link>
            <a href={`/certificates/${p.serial}/pdf?download=1`} className="inline-flex size-9 shrink-0 items-center justify-center rounded-lg text-navy hover:bg-white" aria-label={`Download the certificate for ${p.name} as PDF`}>
              <Download aria-hidden className="size-4" />
            </a>
          </>
        ) : (
          <span className="px-2 text-xs text-slate">No number yet</span>
        )}
      </div>

      {editing && (
        <div className="mt-3 space-y-3 rounded-xl border border-navy/10 bg-paper/60 p-3">
          {noAccount && (
            <div>
              <label className="block text-sm font-semibold text-ink" htmlFor={`email-${p.holder}`}>
                Email address
              </label>
              <input
                id={`email-${p.holder}`}
                type="email"
                value={email}
                maxLength={254}
                autoComplete="off"
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@example.com"
                className="mt-1 min-h-11 w-full rounded-lg border border-navy/15 bg-white px-3 text-sm focus:border-electric focus:outline-none focus:ring-2 focus:ring-electric/30"
              />
              <p className="mt-1 text-xs text-slate-700">They don&apos;t have an account, so this is where their certificate email goes. Only people who manage certificates can see it.</p>
            </div>
          )}
          {noAccount && (
            <div>
              <label className="block text-sm font-semibold text-ink" htmlFor={`name-${p.holder}`}>
                Name as printed
              </label>
              <input
                id={`name-${p.holder}`}
                value={name}
                maxLength={80}
                onChange={(e) => setName(e.target.value)}
                className="mt-1 min-h-11 w-full rounded-lg border border-navy/15 bg-white px-3 text-sm focus:border-electric focus:outline-none focus:ring-2 focus:ring-electric/30"
              />
            </div>
          )}
          {committee && (
            <div>
              <label className="block text-sm font-semibold text-ink" htmlFor={`pos-${p.holder}`}>
                Committee positions, separated by commas
              </label>
              <input
                id={`pos-${p.holder}`}
                value={positions}
                onChange={(e) => setPositions(e.target.value)}
                placeholder="e.g. Vice President, Academic Lead"
                className="mt-1 min-h-11 w-full rounded-lg border border-navy/15 bg-white px-3 text-sm focus:border-electric focus:outline-none focus:ring-2 focus:ring-electric/30"
              />
              <p className="mt-1 text-xs text-slate-700">Up to four. Leave it empty to print their team instead.</p>
            </div>
          )}
          <div className="rounded-xl border border-gold/30 bg-white p-3">
            <button type="button" onClick={() => setRecOpen((v) => !v)} aria-expanded={recOpen} className="flex w-full items-center gap-2 text-left text-sm font-semibold text-ink">
              <Award aria-hidden className="size-4 text-gold-700" /> Special recognition
              <span className="ml-auto text-xs font-normal text-slate-700">{recOpen ? "Hide" : "For someone whose part went beyond the usual wording"}</span>
            </button>
            {recOpen && (
              <div className="mt-3 space-y-3">
                <div>
                  <label className="block text-sm font-semibold text-ink" htmlFor={`rec-${p.holder}`}>
                    What the certificate says, after their name
                  </label>
                  <textarea
                    id={`rec-${p.holder}`}
                    value={recText}
                    maxLength={400}
                    rows={3}
                    onChange={(e) => setRecText(e.target.value)}
                    placeholder="e.g. played a major role in making the **INSPIRE Lincoln 2026 National Medical Research Conference** possible, …"
                    className="mt-1 w-full rounded-lg border border-navy/15 bg-white px-3 py-2 text-sm focus:border-electric focus:outline-none focus:ring-2 focus:ring-electric/30"
                  />
                  <p className="mt-1 text-xs text-slate-700">
                    It becomes a Certificate of Recognition headed &ldquo;Special Recognition&rdquo;, and &ldquo;Hosted at …, on …&rdquo; follows. Put **two stars** round words to print them in bold. {recText.trim().length}/400
                  </p>
                </div>
                <div>
                  <label className="block text-sm font-semibold text-ink" htmlFor={`recmail-${p.holder}`}>
                    The thank-you their email opens with
                  </label>
                  <textarea
                    id={`recmail-${p.holder}`}
                    value={recEmail}
                    maxLength={1500}
                    rows={5}
                    onChange={(e) => setRecEmail(e.target.value)}
                    placeholder="Takes the place of the usual thank-you. A blank line starts a new paragraph."
                    className="mt-1 w-full rounded-lg border border-navy/15 bg-white px-3 py-2 text-sm focus:border-electric focus:outline-none focus:ring-2 focus:ring-electric/30"
                  />
                  <p className="mt-1 text-xs text-slate-700">Only they see this: it isn&apos;t shown on the check page. Clear both boxes to go back to the usual wording.</p>
                </div>
              </div>
            )}
          </div>
          <div>
            <label className="block text-sm font-semibold text-ink" htmlFor={`note-${p.holder}`}>
              Note for the committee (optional)
            </label>
            <input
              id={`note-${p.holder}`}
              value={note}
              maxLength={200}
              onChange={(e) => setNote(e.target.value)}
              placeholder={p.eligible ? "e.g. Why it's held back" : "e.g. Seen at the poster session"}
              className="mt-1 min-h-11 w-full rounded-lg border border-navy/15 bg-white px-3 text-sm focus:border-electric focus:outline-none focus:ring-2 focus:ring-electric/30"
            />
          </div>
          <p className="text-sm text-slate-700">
            {p.eligible
              ? `Holding back ${p.name}'s certificate hides it${released ? " from them" : ""}, and its number shows as withdrawn on the check page.`
              : `Issue ${p.name}'s certificate even though they weren't checked in, for anyone who was there but wasn't scanned.`}
          </p>
          <div className="flex flex-wrap gap-2">
            {(noAccount || committee || recChanged || recOpen) && (
              <button type="button" disabled={pending} onClick={() => save(p.overrideInclude)} className="inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-navy px-4 text-sm font-semibold text-paper">
                <CheckCircle2 aria-hidden className="size-4" /> {pending ? "Saving…" : "Save"}
              </button>
            )}
            <button type="button" disabled={pending} onClick={() => save(!p.eligible)} className={cn("inline-flex min-h-10 items-center gap-1.5 rounded-xl px-4 text-sm font-semibold", p.eligible ? "border border-danger/30 bg-white text-danger" : "bg-navy text-paper")}>
              {p.eligible ? <Ban aria-hidden className="size-4" /> : <UserCheck aria-hidden className="size-4" />} {p.eligible ? "Hold back" : "Issue anyway"}
            </button>
            {p.overrideInclude !== null && (
              <button type="button" disabled={pending} onClick={() => save(null)} className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-navy/15 bg-white px-4 text-sm font-semibold text-ink">
                <Undo2 aria-hidden className="size-4" /> {p.needsCheckIn ? "Go by check-in" : "Issue as usual"}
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
