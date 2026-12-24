"use client";

import { useState, useTransition } from "react";
import { Check, Clock, PenLine } from "lucide-react";
import { cancelCertificateNameRequest, saveCertificateName } from "@/app/portal/certificates/actions";

/**
 * The name printed on their certificates. Most people never need it; it's
 * for accents, a preferred name, or a title such as Dr. A new name is a
 * request: the committee approves it first, so a certificate always names
 * the person who was there.
 */
export function NameEditor({ printed, custom, requested, accountName }: { printed: string; custom: string | null; requested: string | null; accountName: string | null }) {
  const [open, setOpen] = useState(false);
  const [value, setValue] = useState(requested ?? custom ?? printed);
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [pending, start] = useTransition();
  // Shown straight away; the page catches up when it reloads.
  const [waiting, setWaiting] = useState<string | null>(requested);

  const flash = (t: string) => {
    setNote(t);
    setTimeout(() => setNote(null), 3500);
  };

  const submit = (name: string) =>
    start(async () => {
      setError(null);
      const r = await saveCertificateName(name);
      if (!r.ok) {
        setError(r.error ?? "That didn't send.");
        return;
      }
      setOpen(false);
      if (r.status === "requested") {
        setWaiting(name.replace(/\s+/g, " ").trim());
        flash("Request sent");
      } else {
        setWaiting(null);
        flash(r.status === "unchanged" ? "That's already your name" : "Saved");
      }
    });

  const withdraw = () =>
    start(async () => {
      setError(null);
      const r = await cancelCertificateNameRequest();
      if (!r.ok) {
        setError(r.error ?? "That didn't work.");
        return;
      }
      setWaiting(null);
      flash("Request withdrawn");
    });

  return (
    <section aria-labelledby="name-h" className="rounded-2xl border border-navy/10 bg-white p-4 sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 id="name-h" className="font-ui text-[0.68rem] font-semibold uppercase tracking-[0.16em] text-slate">
            Name on your certificates
          </h2>
          <p className="mt-1 font-display text-2xl italic leading-tight text-ink">{printed}</p>
          <p className="mt-1 text-sm text-slate-700">
            Check the spelling, accents and any title (Dr, Prof). If something needs changing, ask and the committee will update it.{" "}
            {note && (
              <span role="status" className="inline-flex items-center gap-1 font-semibold text-success">
                <Check aria-hidden className="size-4" /> {note}
              </span>
            )}
          </p>
        </div>
        {!open && !waiting && (
          <button type="button" onClick={() => setOpen(true)} className="tap inline-flex min-h-11 items-center gap-2 rounded-full border border-navy/15 px-4 font-ui text-sm font-semibold text-ink hover:border-navy/35">
            <PenLine aria-hidden className="size-4" /> Request a change
          </button>
        )}
      </div>

      {waiting && !open && (
        <div className="mt-4 flex flex-col gap-2 rounded-xl border border-gold/35 bg-gold/[0.08] p-3 sm:flex-row sm:items-center sm:gap-3 sm:p-3.5">
          <div className="flex min-w-0 flex-1 items-start gap-3 sm:items-center">
            <span className="icon-chip-sm bg-gold/20 text-gold-700">
              <Clock aria-hidden className="size-4" />
            </span>
            <p className="min-w-0 flex-1 text-sm text-ink">
              You asked for <strong className="font-semibold">{waiting}</strong>. The committee will check it, and your certificate will update once it&apos;s approved.
            </p>
          </div>
          <div className="-mb-1 flex justify-end gap-1 sm:mb-0">
            <button type="button" onClick={() => { setValue(waiting); setOpen(true); }} className="tap inline-flex min-h-11 items-center rounded-full px-3 font-ui text-sm font-semibold text-electric-600 hover:bg-paper">
              Edit
            </button>
            <button type="button" disabled={pending} onClick={withdraw} className="tap inline-flex min-h-11 items-center rounded-full px-3 font-ui text-sm font-semibold text-slate-700 hover:bg-paper disabled:opacity-60">
              Withdraw
            </button>
          </div>
        </div>
      )}

      {open && (
        <form
          className="mt-4 space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            submit(value);
          }}
        >
          <label htmlFor="cert-name" className="block text-sm font-semibold text-ink">
            Print my name as
          </label>
          <input
            id="cert-name"
            value={value}
            onChange={(e) => setValue(e.target.value)}
            maxLength={80}
            minLength={2}
            required
            autoComplete="name"
            aria-invalid={Boolean(error)}
            aria-describedby={error ? "cert-name-err" : "cert-name-hint"}
            className="block min-h-12 w-full rounded-lg border border-navy/20 bg-white px-3 text-base text-ink focus:border-electric focus:outline-none focus:ring-2 focus:ring-electric/30"
          />
          <p id="cert-name-hint" className="text-xs text-slate-700">
            So every certificate names the person who was there, the committee approves changes before they&apos;re printed. It&apos;s usually quick.
          </p>
          {error && (
            <p id="cert-name-err" role="alert" className="text-sm text-danger">
              {error}
            </p>
          )}
          <div className="flex flex-wrap gap-2">
            <button type="submit" disabled={pending} className="tap inline-flex min-h-11 items-center gap-2 rounded-full bg-navy px-5 font-ui text-sm font-semibold text-paper disabled:opacity-60">
              {pending ? "Sending…" : "Send request"}
            </button>
            <button type="button" onClick={() => setOpen(false)} className="tap inline-flex min-h-11 items-center rounded-full px-4 font-ui text-sm font-semibold text-slate-700 hover:bg-paper">
              Cancel
            </button>
            {custom && (
              <button type="button" disabled={pending} onClick={() => submit("")} className="tap ml-auto inline-flex min-h-11 items-center rounded-full px-4 font-ui text-sm font-semibold text-electric-600 hover:bg-paper">
                Use my account name{accountName ? ` (${accountName})` : ""}
              </button>
            )}
          </div>
        </form>
      )}
    </section>
  );
}
