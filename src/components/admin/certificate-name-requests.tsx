"use client";

import { useState, useTransition } from "react";
import { ArrowRight, Check, PenLine, X } from "lucide-react";
import { reviewCertificateName } from "@/app/admin/certificates/actions";
import type { NameRequest } from "@/lib/certificates/server";
import { cn } from "@/lib/cn";

/**
 * Names people have asked to have printed on their certificate. Nothing
 * changes until one of the committee approves it, so nobody can print a
 * certificate for someone who wasn't there.
 */
export function CertificateNameRequests({ requests }: { requests: NameRequest[] }) {
  const [done, setDone] = useState<Record<string, "approved" | "declined">>({});
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [, start] = useTransition();
  if (!requests.length) return null;
  const open = requests.filter((r) => !done[r.userId]).length;

  const review = (r: NameRequest, approve: boolean) => {
    setBusy(r.userId);
    setError(null);
    start(async () => {
      const res = await reviewCertificateName({ userId: r.userId, approve });
      setBusy(null);
      if (!res.ok) {
        setError(res.error ?? "That couldn't be saved.");
        return;
      }
      setDone((d) => ({ ...d, [r.userId]: approve ? "approved" : "declined" }));
    });
  };

  return (
    <section aria-labelledby="name-req-h" className="app-card overflow-hidden">
      <div className="flex items-center gap-3 border-b border-navy/[0.07] p-4">
        <span className="icon-chip-sm bg-gold/20 text-gold-700">
          <PenLine aria-hidden className="size-4" />
        </span>
        <div className="min-w-0">
          <h2 id="name-req-h" className="font-display text-lg leading-tight text-ink">
            Name change requests {open > 0 && <span className="ml-1 rounded-full bg-gold/25 px-2 py-0.5 align-middle font-ui text-xs font-semibold text-gold-700">{open}</span>}
          </h2>
          <p className="text-sm text-slate-700">Their certificate keeps its current name until you approve. Check it&apos;s the same person before you do.</p>
        </div>
      </div>
      {error && (
        <p role="alert" className="border-b border-navy/[0.07] bg-danger/[0.05] px-4 py-2 text-sm text-danger">
          {error}
        </p>
      )}
      <ul className="divide-y divide-navy/[0.07]">
        {requests.map((r) => {
          const outcome = done[r.userId];
          return (
            <li key={r.userId} className={cn("flex flex-col gap-3 p-4 sm:flex-row sm:items-center", outcome && "bg-paper-200/40")}>
              <div className="min-w-0 flex-1">
                <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-ink">
                  <span className="text-slate-700 line-through decoration-slate/40">{r.printed}</span>
                  <ArrowRight aria-label="to" className="size-4 text-slate" />
                  <strong className="font-display text-lg italic">{r.requested}</strong>
                </p>
                <p className="mt-0.5 truncate text-xs text-slate-700">
                  Account: {r.accountName ?? "no name"}
                  {r.email ? ` · ${r.email}` : ""}
                  {r.requestedAt ? ` · asked ${new Date(r.requestedAt).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "Europe/London" })}` : ""}
                </p>
              </div>
              {outcome ? (
                <p role="status" className={cn("inline-flex items-center gap-1.5 font-ui text-sm font-semibold", outcome === "approved" ? "text-success" : "text-slate-700")}>
                  {outcome === "approved" ? <Check aria-hidden className="size-4" /> : <X aria-hidden className="size-4" />}
                  {outcome === "approved" ? "Approved" : "Declined"}
                </p>
              ) : (
                <div className="flex shrink-0 gap-2">
                  <button type="button" disabled={busy === r.userId} onClick={() => review(r, false)} className="tap inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-navy/15 bg-white px-4 text-sm font-semibold text-ink hover:border-navy/40 disabled:opacity-60">
                    <X aria-hidden className="size-4" /> Decline
                  </button>
                  <button type="button" disabled={busy === r.userId} onClick={() => review(r, true)} className="tap inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-navy px-4 text-sm font-semibold text-paper hover:bg-navy-700 disabled:opacity-60">
                    <Check aria-hidden className="size-4" /> Approve
                  </button>
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
