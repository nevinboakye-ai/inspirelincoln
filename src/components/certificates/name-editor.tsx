"use client";

import { useState, useTransition } from "react";
import { Check, PenLine } from "lucide-react";
import { saveCertificateName } from "@/app/portal/certificates/actions";

/**
 * The name printed on their certificates. Most people never need it; it's
 * for accents, a preferred name, or a title such as Dr.
 */
export function NameEditor({ printed, custom, accountName }: { printed: string; custom: string | null; accountName: string | null }) {
  const [open, setOpen] = useState(false);
  const [value, setValue] = useState(custom ?? printed);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [pending, start] = useTransition();

  const submit = (name: string) =>
    start(async () => {
      setError(null);
      const r = await saveCertificateName(name);
      if (!r.ok) {
        setError(r.error ?? "That didn't save.");
        return;
      }
      setSaved(true);
      setOpen(false);
      setTimeout(() => setSaved(false), 2500);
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
            Check the spelling, accents and any title (Dr, Prof) before you print.{" "}
            {saved && (
              <span role="status" className="inline-flex items-center gap-1 font-semibold text-success">
                <Check aria-hidden className="size-4" /> Saved
              </span>
            )}
          </p>
        </div>
        {!open && (
          <button type="button" onClick={() => setOpen(true)} className="tap inline-flex min-h-11 items-center gap-2 rounded-full border border-navy/15 px-4 font-ui text-sm font-semibold text-ink hover:border-navy/35">
            <PenLine aria-hidden className="size-4" /> Change
          </button>
        )}
      </div>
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
            aria-describedby={error ? "cert-name-err" : undefined}
            className="block min-h-12 w-full rounded-lg border border-navy/20 bg-white px-3 text-base text-ink focus:border-electric focus:outline-none focus:ring-2 focus:ring-electric/30"
          />
          {error && (
            <p id="cert-name-err" role="alert" className="text-sm text-danger">
              {error}
            </p>
          )}
          <div className="flex flex-wrap gap-2">
            <button type="submit" disabled={pending} className="tap inline-flex min-h-11 items-center gap-2 rounded-full bg-navy px-5 font-ui text-sm font-semibold text-paper disabled:opacity-60">
              {pending ? "Saving…" : "Save"}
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
