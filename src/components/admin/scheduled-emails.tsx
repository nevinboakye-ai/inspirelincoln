"use client";
import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { AlertTriangle, CalendarClock, CheckCircle2, Eye, Loader2, Mail, Pencil, Search, Send, Users, X, XCircle } from "lucide-react";
import {
  cancelScheduledEmail,
  listScheduledRecipients,
  previewScheduledEmail,
  sendScheduledNow,
  testScheduledEmail,
  updateScheduledEmail,
} from "@/app/admin/scheduled-email-actions";
import type { ScheduledRecipient } from "@/app/admin/committee-actions";
import type { ActionResult } from "@/app/portal/actions";
import { Field, inputClass } from "@/components/forms/field";
import { cn } from "@/lib/cn";
import { SCHEDULED_KIND_LABEL, relativeTo, scheduledWhen, type ScheduledStatus } from "@/lib/email/scheduled-shared";
import { toZonedInputValue } from "@/lib/time";
import { SendTimePicker, isUsable } from "./send-buttons";
import { btn } from "./ui";

export type ScheduledItem = {
  id: string;
  kind: keyof typeof SCHEDULED_KIND_LABEL;
  sendAt: string;
  status: ScheduledStatus;
  subject: string;
  audience: string;
  recipientCount: number | null;
  sendAsName: string | null;
  mine: boolean;
  /** The wording that can be changed, from the form as it was filled in. */
  text: { subject?: string; body?: string; note?: string; date?: string; time?: string };
  startedAt: string | null;
  finishedAt: string | null;
  cancelledAt: string | null;
  result: string | null;
};

const STATUS: Record<ScheduledStatus, { label: string; cls: string }> = {
  scheduled: { label: "Scheduled", cls: "bg-electric/10 text-electric-600" },
  sending: { label: "Sending now", cls: "bg-gold/20 text-ink" },
  sent: { label: "Sent", cls: "bg-success/10 text-success" },
  failed: { label: "Didn't send", cls: "bg-danger/10 text-danger" },
  cancelled: { label: "Cancelled", cls: "bg-paper-200 text-slate-700" },
};

function useNow() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 30_000);
    return () => clearInterval(t);
  }, []);
  return now;
}

/**
 * Emails waiting to go, newest due first, and what happened to recent ones.
 * Each can be previewed person by person, changed, tested, sent straight
 * away or cancelled until it starts sending.
 */
export function ScheduledEmails({ upcoming, finished, health }: { upcoming: ScheduledItem[]; finished: ScheduledItem[]; health: { problem: string | null; checkedAt: string | null } }) {
  const now = useNow();
  const overdue = upcoming.some((u) => u.status === "scheduled" && new Date(u.sendAt).getTime() < now.getTime() - 15 * 60_000);
  return (
    <div className="space-y-5">
      {health.problem ? (
        <p role="alert" className="flex gap-2 rounded-md border border-danger/25 bg-danger/[0.06] p-3 text-sm text-danger">
          <AlertTriangle aria-hidden className="mt-0.5 size-4 shrink-0" /> <span>{health.problem}</span>
        </p>
      ) : overdue ? (
        <p role="alert" className="flex gap-2 rounded-md border border-gold-600/40 bg-gold/10 p-3 text-sm text-ink">
          <AlertTriangle aria-hidden className="mt-0.5 size-4 shrink-0" />
          <span>
            An email is more than 15 minutes late. {health.checkedAt ? `The sender last checked ${relativeTo(health.checkedAt, now)}.` : "The sender hasn't run yet."} Check that the &ldquo;Scheduled emails&rdquo; job is running in GitHub Actions with the CRON_SECRET repository secret, or use Send now.
          </span>
        </p>
      ) : null}
      {upcoming.length ? (
        <ul className="space-y-3">
          {upcoming.map((item) => <ScheduledCard key={item.id} item={item} now={now} />)}
        </ul>
      ) : (
        <p className="text-sm text-slate-700">Nothing is scheduled. To send an email later, fill it in below and press &ldquo;Schedule for later&rdquo;.</p>
      )}
      {!health.problem && upcoming.length > 0 && (
        <p className="text-xs text-slate">
          Emails go within a few minutes of their time. {health.checkedAt ? `The sender last checked ${relativeTo(health.checkedAt, now)}.` : ""}
        </p>
      )}
      {finished.length > 0 && (
        <details open={finished.some((f) => f.status === "failed" && f.finishedAt && now.getTime() - new Date(f.finishedAt).getTime() < 3 * 86_400_000)} className="rounded-xl border border-navy/10 bg-white">
          <summary className="min-h-11 cursor-pointer px-4 py-3 text-sm font-semibold text-ink">Recently sent, failed or cancelled ({finished.length})</summary>
          <ul className="divide-y divide-navy/10 border-t border-navy/10">
            {finished.map((f) => (
              <li key={f.id} className="px-4 py-3 text-sm">
                <p className="flex flex-wrap items-center gap-2">
                  <StatusBadge status={f.status} />
                  <span className="font-medium text-ink">{f.subject}</span>
                </p>
                <p className="mt-1 text-slate-700">
                  {SCHEDULED_KIND_LABEL[f.kind]} · {f.status === "cancelled"
                    ? `Was due ${scheduledWhen(f.sendAt)}, cancelled ${f.cancelledAt ? relativeTo(f.cancelledAt, now) : ""}`
                    : f.startedAt && new Date(f.startedAt).getTime() < new Date(f.sendAt).getTime() - 60_000
                      ? `Sent early with Send now (was due ${scheduledWhen(f.sendAt)})${f.finishedAt ? `, ${relativeTo(f.finishedAt, now)}` : ""}`
                      : `Due ${scheduledWhen(f.sendAt)}${f.finishedAt ? `, finished ${relativeTo(f.finishedAt, now)}` : ""}`}
                  {f.sendAsName ? ` · ${f.sendAsName}` : ""}
                </p>
                {f.result && <p className={cn("mt-1", f.status === "failed" ? "text-danger" : "text-slate-700")}>{f.result}</p>}
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}

function StatusBadge({ status }: { status: ScheduledStatus }) {
  return <span className={cn("rounded-full px-2 py-0.5 text-xs font-semibold", STATUS[status].cls)}>{STATUS[status].label}</span>;
}

type Panel = "preview" | "edit" | "send" | "cancel" | null;

function ScheduledCard({ item, now }: { item: ScheduledItem; now: Date }) {
  const router = useRouter();
  const [panel, setPanel] = useState<Panel>(null);
  const [result, setResult] = useState<ActionResult>(null);
  const [busy, startBusy] = useTransition();
  const at = new Date(item.sendAt);
  const due = at.getTime() <= now.getTime();
  const sending = item.status === "sending";
  const run = (fn: () => Promise<ActionResult>, after?: () => void) =>
    startBusy(async () => {
      const r = await fn();
      setResult(r);
      if (r?.ok) {
        after?.();
        router.refresh();
      }
    });
  const toggle = (p: Panel) => {
    setPanel(panel === p ? null : p);
    setResult(null);
  };
  return (
    <li className={cn("rounded-xl border bg-white", panel ? "border-navy/40" : "border-navy/15")}>
      <div className="flex flex-wrap items-start gap-4 p-4">
        <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-paper text-navy">
          <CalendarClock aria-hidden className="size-5" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="flex flex-wrap items-center gap-2 text-xs font-semibold uppercase tracking-wide text-slate">
            {SCHEDULED_KIND_LABEL[item.kind]} <StatusBadge status={item.status} />
          </p>
          <p className="mt-1 font-semibold text-ink">{item.subject}</p>
          <p className="mt-1 text-sm text-ink">
            {sending ? "Sending now." : due ? <>Due now: going out within a few minutes.</> : <><strong>{scheduledWhen(at)}</strong> <span className="text-slate-700">(UK time), {relativeTo(at, now)}</span></>}
          </p>
          <p className="mt-1 text-sm text-slate-700">{item.audience}</p>
          <p className="mt-1 text-sm text-slate-700">
            {item.kind !== "direct" && item.recipientCount !== null ? `${item.recipientCount} ${item.recipientCount === 1 ? "person" : "people"} when scheduled · ` : ""}
            Signed and sent by {item.mine ? "you" : item.sendAsName || "a committee member"}
          </p>
        </div>
      </div>
      {!sending && (
        <div className="flex flex-wrap gap-1 border-t border-navy/10 px-3 py-2">
          <ActionButton icon={Eye} active={panel === "preview"} onClick={() => toggle("preview")}>Preview each email</ActionButton>
          <ActionButton icon={Pencil} active={panel === "edit"} onClick={() => toggle("edit")}>Change</ActionButton>
          <ActionButton icon={Mail} onClick={() => { setPanel(null); run(() => testScheduledEmail(item.id)); }} disabled={busy}>Send me a test</ActionButton>
          <ActionButton icon={Send} active={panel === "send"} onClick={() => toggle("send")}>Send now</ActionButton>
          <ActionButton icon={XCircle} active={panel === "cancel"} onClick={() => toggle("cancel")} danger>Cancel</ActionButton>
        </div>
      )}
      {result && (result.error || result.message) && (
        <p role={result.error ? "alert" : "status"} className={cn("mx-4 mb-3 rounded-md border p-3 text-sm font-medium", result.error ? "border-danger/25 bg-danger/[0.06] text-danger" : "border-success/25 bg-success/[0.06] text-success")}>
          {result.error ?? result.message}
        </p>
      )}
      {panel === "send" && (
        <Confirm
          text={`Send it now instead of ${scheduledWhen(at)}? It goes straight away, signed by you, and comes off the schedule. Emails can't be recalled.`}
          yes="Yes, send it now"
          busy={busy}
          onYes={() => run(() => sendScheduledNow(item.id), () => setPanel(null))}
          onNo={() => setPanel(null)}
        />
      )}
      {panel === "cancel" && (
        <Confirm
          text="Cancel this email? Nobody will get it. You can schedule it again from the form below."
          yes="Yes, cancel it"
          danger
          busy={busy}
          onYes={() => run(() => cancelScheduledEmail(item.id), () => setPanel(null))}
          onNo={() => setPanel(null)}
        />
      )}
      {panel === "edit" && <EditPanel item={item} busy={busy} onSave={(v) => run(() => updateScheduledEmail(item.id, v), () => setPanel(null))} onClose={() => setPanel(null)} />}
      {panel === "preview" && <PreviewPanel item={item} />}
    </li>
  );
}

function ActionButton({ icon: Icon, children, onClick, active, danger, disabled }: { icon: typeof Eye; children: string; onClick: () => void; active?: boolean; danger?: boolean; disabled?: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-expanded={active}
      className={cn(
        "inline-flex min-h-10 items-center gap-1.5 rounded-[3px] px-3 text-sm font-semibold disabled:opacity-60",
        danger ? "text-danger hover:bg-danger/[0.05]" : "text-electric-600 hover:bg-paper",
        active && (danger ? "bg-danger/[0.05]" : "bg-paper"),
      )}
    >
      <Icon aria-hidden className="size-4" /> {children}
    </button>
  );
}

function Confirm({ text, yes, onYes, onNo, busy, danger }: { text: string; yes: string; onYes: () => void; onNo: () => void; busy: boolean; danger?: boolean }) {
  return (
    <div className="border-t border-navy/10 bg-paper p-4">
      <p className="text-sm text-ink">{text}</p>
      <div className="mt-3 flex flex-wrap gap-2">
        <button type="button" onClick={onYes} disabled={busy} className={danger ? btn.danger : btn.primary}>
          {busy && <Loader2 aria-hidden className="size-4 animate-spin" />} {yes}
        </button>
        <button type="button" onClick={onNo} className="min-h-11 px-3 text-sm font-medium text-slate-700">Keep it as it is</button>
      </div>
    </div>
  );
}

/** Change when it goes, and its wording. Saving makes you the sender. */
function EditPanel({ item, busy, onSave, onClose }: { item: ScheduledItem; busy: boolean; onSave: (v: Parameters<typeof updateScheduledEmail>[1]) => void; onClose: () => void }) {
  const now = useNow();
  const [when] = useState(() => toZonedInputValue(item.sendAt));
  const [date, setDate] = useState(when.slice(0, 10));
  const [time, setTime] = useState(when.slice(11, 16));
  const [text, setText] = useState(item.text);
  const set = (k: keyof ScheduledItem["text"], v: string) => setText({ ...text, [k]: v });
  const usable = isUsable(date, time, now);
  const id = item.id.slice(0, 8);
  return (
    <div className="space-y-4 border-t border-navy/10 bg-paper p-4">
      <div>
        <p className="mb-2 text-sm font-semibold text-ink">When it goes</p>
        <SendTimePicker idPrefix={`edit-${id}`} date={date} time={time} onChange={(d, t) => { setDate(d); setTime(t); }} />
      </div>
      {item.text.subject !== undefined && (
        <Field id={`edit-${id}-subject`} label="Subject" required>
          <input id={`edit-${id}-subject`} maxLength={160} value={text.subject ?? ""} onChange={(e) => set("subject", e.target.value)} className={inputClass} />
        </Field>
      )}
      {item.text.body !== undefined && (
        <Field id={`edit-${id}-body`} label="Message" required hint="Placeholders such as {first_name} are filled in for each person.">
          <textarea id={`edit-${id}-body`} rows={12} maxLength={10000} value={text.body ?? ""} onChange={(e) => set("body", e.target.value)} className={inputClass} />
        </Field>
      )}
      {item.kind === "reminder" && (
        <div className="flex flex-wrap gap-3">
          <Field id={`edit-${id}-date`} label="Deadline date" required>
            <input id={`edit-${id}-date`} type="date" value={text.date ?? ""} onChange={(e) => set("date", e.target.value)} className={inputClass} />
          </Field>
          <Field id={`edit-${id}-time`} label="Deadline time (optional)">
            <input id={`edit-${id}-time`} type="time" value={text.time ?? ""} onChange={(e) => set("time", e.target.value)} className={inputClass} />
          </Field>
        </div>
      )}
      {(item.kind === "reminder" || item.kind === "certificates") && (
        <Field id={`edit-${id}-note`} label="Your note (optional)">
          <textarea id={`edit-${id}-note`} rows={4} maxLength={1500} value={text.note ?? ""} onChange={(e) => set("note", e.target.value)} className={inputClass} />
        </Field>
      )}
      <p className="text-sm text-slate-700">
        To change who it goes to, cancel it and schedule it again from the form below.{!item.mine ? " Saving makes you the sender: it will be signed by you." : ""}
      </p>
      <div className="flex flex-wrap gap-2">
        <button type="button" disabled={busy || !usable} onClick={() => onSave({ sendAt: `${date}T${time}`, ...text })} className={btn.primary}>
          {busy && <Loader2 aria-hidden className="size-4 animate-spin" />} Save changes
        </button>
        <button type="button" onClick={onClose} className="min-h-11 px-3 text-sm font-medium text-slate-700">Close</button>
      </div>
    </div>
  );
}

/**
 * Everyone it would go to if it went now, each with their own email exactly
 * as they'd get it: their name, their tasks or certificates, their title.
 */
function PreviewPanel({ item }: { item: ScheduledItem }) {
  const [people, setPeople] = useState<ScheduledRecipient[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [chosen, setChosen] = useState<string | null>(null);
  const [preview, setPreview] = useState<{ email: string; subject: string; html: string } | null>(null);
  const [loading, setLoading] = useState<string | null>(null);

  const show = async (email: string) => {
    setChosen(email);
    setLoading(email);
    const r = await previewScheduledEmail(item.id, email);
    setLoading(null);
    if (r.ok) {
      setPreview({ email, subject: r.subject, html: r.html });
      setError(null);
    } else setError(r.error);
  };

  useEffect(() => {
    let live = true;
    listScheduledRecipients(item.id).then(async (r) => {
      if (!live) return;
      if (!r.ok) return setError(r.error);
      setPeople(r.people);
      if (r.people[0]) {
        setChosen(r.people[0].email);
        const p = await previewScheduledEmail(item.id, r.people[0].email);
        if (live && p.ok) setPreview({ email: r.people[0].email, subject: p.subject, html: p.html });
      }
    });
    return () => {
      live = false;
    };
  }, [item.id]);

  const q = query.trim().toLowerCase();
  const shown = (people ?? []).filter((p) => !q || [p.name, p.email, p.detail].some((v) => v.toLowerCase().includes(q)));
  const index = people && chosen ? people.findIndex((p) => p.email === chosen) : -1;
  const step = (d: number) => {
    if (!people || index < 0) return;
    const next = people[index + d];
    if (next) show(next.email);
  };

  return (
    <div className="border-t border-navy/10 bg-paper p-4">
      {error && <p role="alert" className="mb-3 rounded-md border border-danger/25 bg-danger/[0.06] p-3 text-sm font-medium text-danger">{error}</p>}
      {people === null && !error ? (
        <p className="flex items-center gap-2 text-sm text-slate-700"><Loader2 aria-hidden className="size-4 animate-spin" /> Working out who it goes to…</p>
      ) : people && (
        <div className="grid gap-4 lg:grid-cols-[minmax(0,20rem)_minmax(0,1fr)]">
          <div className="min-w-0">
            <p className="mb-2 flex items-center gap-2 text-sm font-semibold text-ink">
              <Users aria-hidden className="size-4" /> {people.length} {people.length === 1 ? "person" : "people"} if it went now
            </p>
            {people.length > 6 && (
              <label className="relative mb-2 block">
                <span className="sr-only">Search recipients</span>
                <Search aria-hidden className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate" />
                <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search by name or email" className={cn(inputClass, "pl-9")} />
              </label>
            )}
            <ul className="max-h-[32rem] divide-y divide-navy/10 overflow-auto rounded-xl border border-navy/10 bg-white">
              {shown.map((p) => (
                <li key={p.email}>
                  <button
                    type="button"
                    onClick={() => show(p.email)}
                    aria-current={chosen === p.email}
                    className={cn("flex w-full items-start gap-2 px-3 py-2.5 text-left text-sm hover:bg-paper", chosen === p.email && "bg-electric/[0.06]")}
                  >
                    <span className="min-w-0 flex-1">
                      <span className="block font-medium text-ink">{p.name}</span>
                      <span className="block break-all text-xs text-slate">{p.email}</span>
                      {p.detail && <span className="block text-xs text-slate-700">{p.detail}</span>}
                    </span>
                    {loading === p.email ? <Loader2 aria-hidden className="mt-0.5 size-4 shrink-0 animate-spin text-slate" /> : chosen === p.email ? <CheckCircle2 aria-hidden className="mt-0.5 size-4 shrink-0 text-electric-600" /> : null}
                  </button>
                </li>
              ))}
              {!shown.length && <li className="px-3 py-6 text-center text-sm text-slate-700">{people.length ? "Nobody matches." : "Nobody would get it right now."}</li>}
            </ul>
          </div>
          <div className="min-w-0">
            {preview ? (
              <section aria-label="Email preview" className="overflow-hidden rounded-xl border border-navy/15 bg-white">
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-navy/10 bg-paper p-3">
                  <div className="min-w-0 text-sm">
                    <p className="text-slate">To {people.find((p) => p.email === preview.email)?.name ?? preview.email} ({index + 1} of {people.length})</p>
                    <p className="font-semibold text-ink">{preview.subject}</p>
                  </div>
                  <div className="flex gap-1">
                    <button type="button" onClick={() => step(-1)} disabled={index <= 0 || loading !== null} className="min-h-10 rounded-[3px] px-3 text-sm font-semibold text-electric-600 hover:bg-white disabled:opacity-40">Previous</button>
                    <button type="button" onClick={() => step(1)} disabled={index >= people.length - 1 || loading !== null} className="min-h-10 rounded-[3px] px-3 text-sm font-semibold text-electric-600 hover:bg-white disabled:opacity-40">Next</button>
                    <button type="button" onClick={() => { setPreview(null); setChosen(null); }} aria-label="Close preview" className="inline-flex min-h-10 min-w-10 items-center justify-center rounded-[3px] text-slate-700 hover:bg-white">
                      <X aria-hidden className="size-4" />
                    </button>
                  </div>
                </div>
                <iframe title={`Email preview for ${preview.email}`} srcDoc={preview.html} sandbox="" className="h-[40rem] w-full bg-paper" />
              </section>
            ) : (
              <p className="rounded-xl border border-dashed border-navy/20 p-6 text-center text-sm text-slate-700">Choose someone to see their email.</p>
            )}
            <p className="mt-2 text-xs text-slate">
              Login details show as a sample: real temporary passwords are only made when it sends. Who gets it, and what each email says, is worked out again when it goes.
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
