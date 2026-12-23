"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { Award, CheckCircle2, Lock, Mail, Unlock } from "lucide-react";
import { setCertificatesReleased } from "@/app/admin/certificates/actions";
import { btn } from "@/components/admin/ui";
import { cn } from "@/lib/cn";

/**
 * The release switch, with what releasing does spelled out and a second
 * step to confirm, because everyone can download straight away.
 */
export function ReleaseControl({
  released,
  people,
  certificates,
  notCheckedIn,
  counts,
}: {
  released: boolean;
  people: number;
  certificates: number;
  notCheckedIn: number;
  counts: { kind: string; label: string; n: number }[];
}) {
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const [justReleased, setJustReleased] = useState(false);

  const run = (on: boolean) =>
    start(async () => {
      setError(null);
      const r = await setCertificatesReleased(on);
      if (!r.ok) setError(r.error ?? "That didn't work.");
      else {
        setConfirming(false);
        setJustReleased(on);
      }
    });

  return (
    <section
      aria-labelledby="release-h"
      className={cn("overflow-hidden rounded-2xl border", released ? "border-success/25 bg-white" : "border-navy/10 bg-white")}
    >
      <div className="grid gap-5 p-4 sm:p-6 lg:grid-cols-[1fr_auto] lg:items-center">
        <div className="min-w-0">
          <p className={cn("inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 font-ui text-[0.7rem] font-semibold uppercase tracking-wider", released ? "bg-success/10 text-success" : "bg-paper-200 text-slate-700")}>
            {released ? <Unlock aria-hidden className="size-3" /> : <Lock aria-hidden className="size-3" />} {released ? "Released" : "Not released"}
          </p>
          <h2 id="release-h" className="mt-2 font-display text-2xl leading-tight text-ink">
            {certificates} certificate{certificates === 1 ? "" : "s"} for {people} {people === 1 ? "person" : "people"}
          </h2>
          <p className="mt-1 text-sm text-slate-700">
            {released
              ? "Everyone below marked Issued can download theirs from My Hub, and anyone can check a certificate number on the public check page."
              : "Only people who can manage certificates can see them. Releasing lets everyone marked Issued download theirs from My Hub straight away."}
            {notCheckedIn > 0 && ` ${notCheckedIn} ${notCheckedIn === 1 ? "person who wasn't" : "people who weren't"} checked in won't get one unless you issue it by hand.`}
          </p>
          {counts.length > 0 && (
            <ul className="mt-3 flex flex-wrap gap-2">
              {counts.map((c) => (
                <li key={c.kind} className="inline-flex items-center gap-1.5 rounded-full bg-paper px-3 py-1 text-sm text-ink">
                  <Award aria-hidden className="size-3.5 text-gold-700" />
                  <span className="font-semibold tabular-nums">{c.n}</span> {c.label}
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="flex flex-col gap-2 lg:w-72">
          {!confirming ? (
            released ? (
              <button type="button" className={btn.secondary} onClick={() => setConfirming(true)} disabled={pending}>
                <Lock aria-hidden className="size-4" /> Take them down
              </button>
            ) : (
              <button type="button" className={btn.primary} onClick={() => setConfirming(true)} disabled={pending || certificates === 0}>
                <Unlock aria-hidden className="size-4" /> Release certificates
              </button>
            )
          ) : (
            <div role="alertdialog" aria-labelledby="confirm-h" className="rounded-xl border border-navy/15 bg-paper p-3">
              <p id="confirm-h" className="text-sm font-semibold text-ink">
                {released ? "Hide everyone's certificates again?" : `Release ${certificates} certificates to ${people} people now?`}
              </p>
              <p className="mt-1 text-xs text-slate-700">
                {released ? "People who've already downloaded theirs keep them, and their numbers stay valid." : "Check a few previews first. You can take them down again later."}
              </p>
              <div className="mt-3 flex gap-2">
                <button type="button" className={cn(btn.primary, "flex-1")} onClick={() => run(!released)} disabled={pending}>
                  {pending ? "Saving…" : released ? "Take down" : "Release"}
                </button>
                <button type="button" className={btn.secondary} onClick={() => setConfirming(false)} disabled={pending}>
                  Cancel
                </button>
              </div>
            </div>
          )}
          {error && (
            <p role="alert" className="text-sm text-danger">
              {error}
            </p>
          )}
        </div>
      </div>
      {(justReleased || released) && (
        <div className="flex flex-wrap items-center gap-3 border-t border-success/20 bg-success/[0.05] px-4 py-3 sm:px-6">
          <CheckCircle2 aria-hidden className="size-5 text-success" />
          <p className="flex-1 text-sm text-ink">Let everyone know their certificate is ready, with thanks for their part on the day.</p>
          <Link href="/admin/email?template=certificates" className={btn.secondary}>
            <Mail aria-hidden className="size-4" /> Write the email
          </Link>
        </div>
      )}
    </section>
  );
}
