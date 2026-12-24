"use client";
import Link from "next/link";
import { useActionState, useEffect, useMemo, useState } from "react";
import { AlertTriangle, Award, BookOpen, CheckCircle2, Eye, Gift, KeyRound, Loader2, Lock, Paperclip, X } from "lucide-react";
import { listCertificateRecipients, previewCertificateEmail, sendCertificateEmails, type CertEmailMissing, type CertEmailRow } from "@/app/admin/certificate-email-actions";
import type { ActionResult } from "@/app/portal/actions";
import { ResultBanner } from "@/components/portal/profile-forms";
import { Field, inputClass } from "@/components/forms/field";
import { submitWithoutReset } from "@/lib/use-action-form";
import { CERT_EMAIL_LEADS, type CertEmailLead } from "@/lib/email/certificate-email";
import { CERT_KIND_LABEL, type CertKind } from "@/lib/certificates/kinds";
import { cn } from "@/lib/cn";
import { SendButtons } from "./send-buttons";
import { btn } from "./ui";

const LEAD_LABEL = Object.fromEntries(CERT_EMAIL_LEADS.map((l) => [l.id, l.label])) as Record<CertEmailLead, string>;

/**
 * "Your certificate is ready": everyone with a certificate gets their own
 * email, thanking them for what they did on the day. See how each group's
 * email reads, check who gets it, send yourself a test, then send.
 */
export function CertificateEmailForm() {
  const [people, setPeople] = useState<CertEmailRow[] | null>(null);
  const [released, setReleased] = useState(false);
  const [booklet, setBooklet] = useState(false);
  const [missing, setMissing] = useState<CertEmailMissing[]>([]);
  const [notCheckedIn, setNotCheckedIn] = useState(0);
  const [loginAvailable, setLoginAvailable] = useState(true);
  const [withLogin, setWithLogin] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const [excluded, setExcluded] = useState<Set<string>>(new Set());
  const [query, setQuery] = useState("");
  const [confirming, setConfirming] = useState(false);
  const [lead, setLead] = useState<CertEmailLead | "">("");
  const [preview, setPreview] = useState<{ who: string; subject: string; html: string } | null>(null);
  const [previewing, setPreviewing] = useState<string | null>(null);
  const [state, action, pending] = useActionState<ActionResult, FormData>(sendCertificateEmails, null);

  useEffect(() => {
    let live = true;
    listCertificateRecipients().then((r) => {
      if (!live) return;
      setPeople(r.ok ? r.people : []);
      setReleased(r.ok && r.released);
      setBooklet(r.ok && r.booklet);
      setMissing(r.ok ? r.missing : []);
      setNotCheckedIn(r.ok ? r.notCheckedIn : 0);
      setLoginAvailable(!r.ok || r.loginAvailable);
      setLoadError(r.ok ? null : r.error);
    });
    return () => {
      live = false;
    };
  }, [state]);

  const all = useMemo(() => people ?? [], [people]);
  const groups = useMemo(() => {
    // Everyone in the group, whichever email they get: an oral presenter who
    // won a prize counts as an oral presenter too (their email leads with the
    // prize, and thanks them for the talk), so this matches the Certificates page.
    const n = new Map<CertEmailLead, number>();
    const led = new Map<CertEmailLead, number>();
    for (const p of all) {
      for (const g of p.groups) n.set(g, (n.get(g) ?? 0) + 1);
      led.set(p.lead, (led.get(p.lead) ?? 0) + 1);
    }
    return CERT_EMAIL_LEADS.filter((l) => n.has(l.id)).map((l) => ({ ...l, n: n.get(l.id)!, led: led.get(l.id) ?? 0 }));
  }, [all]);
  const q = query.trim().toLowerCase();
  const shown = all.filter((p) => (!lead || p.groups.includes(lead)) && (!q || [p.name, p.email].some((v) => v.toLowerCase().includes(q))));
  const sending = all.filter((p) => !excluded.has(p.email));
  const pros = sending.filter((p) => p.professional);
  const newAccounts = pros.filter((p) => p.noAccount).length;
  const winners = all.filter((p) => p.prizes.length);

  const show = async (args: { email: string | null; lead?: CertEmailLead }) => {
    setPreviewing(args.email ?? args.lead ?? "sample");
    const r = await previewCertificateEmail({ email: args.email, lead: args.lead, note, login: withLogin });
    setPreviewing(null);
    if (r.ok) setPreview({ who: r.who, subject: r.subject, html: r.html });
    else setLoadError(r.error);
  };

  const flip = (email: string) => {
    const next = new Set(excluded);
    if (next.has(email)) next.delete(email);
    else next.add(email);
    setExcluded(next);
    setConfirming(false);
  };

  return (
    <form onSubmit={submitWithoutReset(action)} className="space-y-6" onChange={() => setConfirming(false)}>
      <ResultBanner state={state} />
      <input type="hidden" name="lead" value={lead} />
      {[...excluded].map((e) => (
        <input key={e} type="hidden" name="exclude" value={e} />
      ))}

      {people !== null && !released && !loadError && (
        <p className="flex items-start gap-2 rounded-lg border border-warning/25 bg-warning/[0.06] p-3 text-sm text-slate-700">
          <Lock aria-hidden className="mt-0.5 size-4 shrink-0 text-warning" />
          <span>
            Certificates aren&apos;t released yet, so you can preview and send yourself a test, but not send to everyone.{" "}
            <Link href="/admin/certificates" className="font-semibold text-electric-600 underline">
              Release them
            </Link>{" "}
            first so the link in the email works.
          </span>
        </p>
      )}

      {people !== null && !loadError && (
        <p className="flex items-start gap-2 rounded-lg border border-slate-200 bg-slate-50 p-3 text-sm text-slate-700">
          <BookOpen aria-hidden className="mt-0.5 size-4 shrink-0 text-electric-600" />
          <span>
            {booklet ? (
              <>The post-conference booklet is switched on, so the email also announces it and links everyone to the Release page.</>
            ) : (
              <>
                The Release page is switched off, so the email doesn&apos;t mention the post-conference booklet yet. Switch it on in{" "}
                <Link href="/admin/platform" className="font-semibold text-electric-600 underline">
                  Site switches
                </Link>{" "}
                and the email will announce both. A scheduled send checks this when it goes.
              </>
            )}
          </span>
        </p>
      )}

      {people !== null && !loadError && (
        <section aria-labelledby="cert-missing" className={cn("rounded-lg border p-4", missing.length ? "border-warning/30 bg-warning/[0.05]" : "border-success/25 bg-white")}>
          <h3 id="cert-missing" className="flex items-center gap-2 font-semibold text-ink">
            {missing.length ? <AlertTriangle aria-hidden className="size-4 text-warning" /> : <CheckCircle2 aria-hidden className="size-4 text-success" />}
            {missing.length
              ? `${missing.length} ${missing.length === 1 ? "person who was there won't" : "people who were there won't"} get this email`
              : "Everyone who was there gets this email"}
          </h3>
          <p className="mt-1 text-sm text-slate-700">
            Checked in, or a judge, speaker, workshop lead or committee member, who don&apos;t need checking in.
            {notCheckedIn > 0 && ` ${notCheckedIn} ${notCheckedIn === 1 ? "person who registered wasn't" : "people who registered weren't"} checked in, so they have no certificate and aren't counted here.`}
          </p>
          {missing.length > 0 && (
            <ul className="mt-3 divide-y divide-navy/5 rounded-md border border-navy/10 bg-white">
              {missing.map((m) => (
                <li key={m.name + m.reason} className="px-3 py-2 text-sm">
                  <p className="font-medium text-ink">
                    {m.name}
                    {m.groups.length > 0 && <span className="font-normal text-slate"> · {m.groups.map((g) => LEAD_LABEL[g]).join(", ")}</span>}
                  </p>
                  <p className="text-slate-700">
                    {m.reason}
                    {m.fix === "certificates" && (
                      <>
                        {" "}
                        <Link href="/admin/certificates" className="font-semibold text-electric-600 underline">
                          Certificates
                        </Link>
                      </>
                    )}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      {groups.length > 0 && (
        <fieldset>
          <legend className="mb-2 text-sm font-semibold text-ink">Each group&apos;s email is written for them. Choose one to see it.</legend>
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {groups.map((g) => (
              <button
                key={g.id}
                type="button"
                onClick={() => {
                  setLead(lead === g.id ? "" : g.id);
                  void show({ email: null, lead: g.id });
                }}
                className={cn(
                  "flex items-center gap-3 rounded-lg border p-3 text-left text-sm transition-colors",
                  lead === g.id ? "border-navy bg-paper ring-1 ring-navy" : "border-navy/15 bg-white hover:border-navy/40",
                )}
              >
                <Award aria-hidden className="size-4 shrink-0 text-gold-700" />
                <span className="min-w-0 flex-1">
                  <span className="block font-semibold text-ink">{g.label}</span>
                  <span className="text-slate-700">
                    {g.n} {g.n === 1 ? "person" : "people"}
                  </span>
                  {g.led < g.n && (
                    <span className="mt-0.5 block text-xs text-slate">
                      {g.n - g.led} also {g.n - g.led === 1 ? "has" : "have"} another part, so their email leads with that and thanks them for this too
                    </span>
                  )}
                </span>
                {previewing === g.id ? <Loader2 aria-hidden className="size-4 animate-spin text-slate" /> : <Eye aria-hidden className="size-4 text-electric-600" />}
              </button>
            ))}
          </div>
          <p className="mt-2 text-xs text-slate-700">Each person gets one email, counted in every group they&apos;re in. People with more than one part (a presenter who also judged, say) are thanked for both, and every certificate they have is listed.</p>
        </fieldset>
      )}

      {people !== null && !loadError && (
        <section aria-labelledby="cert-prizes" className="rounded-lg border border-gold-700/25 bg-white p-4">
          <h3 id="cert-prizes" className="flex items-center gap-2 font-semibold text-ink">
            <Gift aria-hidden className="size-4 text-gold-700" />
            {winners.length
              ? `${winners.length} prize ${winners.length === 1 ? "winner" : "winners"} also read that you'll email them separately about receiving their prize`
              : "No prize winners yet"}
          </h3>
          <p className="mt-1 text-sm text-slate-700">
            {winners.length
              ? "Only these people get that line. They're the winners and runners-up set on the Presenters page. Highly Commended has no prize, so it isn't included."
              : "Winners and runners-up set on the Presenters page are told you'll email them separately about their prize."}
          </p>
          {winners.length > 0 && (
            <ul className="mt-3 divide-y divide-navy/5 rounded-md border border-navy/10">
              {winners.map((p) => (
                <li key={p.email} className="px-3 py-2 text-sm">
                  <p className={cn("font-medium text-ink", excluded.has(p.email) && "text-slate line-through")}>{p.name}</p>
                  {p.prizes.map((z) => (
                    <p key={z.label} className="text-slate-700">
                      {z.label}
                      {z.title && <span className="text-slate"> · “{z.title}”</span>}
                      {z.shared.length > 0 && (
                        <span className="mt-0.5 flex items-start gap-1.5 font-medium text-warning">
                          <AlertTriangle aria-hidden className="mt-0.5 size-3.5 shrink-0" />
                          Shared with {z.shared.join(" and ")}. Each will read they&apos;re getting a prize, so check that&apos;s right.
                        </span>
                      )}
                    </p>
                  ))}
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      {all.some((p) => p.professional) && (
        <div className="rounded-lg border border-navy/15 bg-white p-4">
          <p className="flex items-center gap-2 font-semibold text-ink">
            <Paperclip aria-hidden className="size-4 text-gold-700" /> Speakers, workshop leads and judges get their certificate attached
          </p>
          <p className="mt-1 text-sm text-slate-700">So does anyone without an account. Everyone else downloads theirs from My Hub.</p>
          <label className="mt-3 flex items-start gap-3 text-sm">
            <input type="checkbox" name="login" checked={withLogin} onChange={(e) => setWithLogin(e.target.checked)} className="mt-0.5 size-4 shrink-0 accent-navy" />
            <span>
              <span className="font-semibold text-ink">Include their login details</span>
              <span className="block text-slate-700">
                So they can sign in for the post-conference booklet, photos, feedback form and their certificate in 3D. Anyone who has chosen a password keeps it; anyone else gets a temporary one.
                {newAccounts > 0 && ` ${newAccounts} ${newAccounts === 1 ? "person doesn't" : "people don't"} have an account yet, so one is made for them, keeping their certificate and its number.`}
              </span>
              {withLogin && !loginAvailable && <span className="mt-1 block font-medium text-danger">This needs SUPABASE_SERVICE_ROLE_KEY in Vercel. Add it and redeploy, or untick this.</span>}
            </span>
          </label>
        </div>
      )}

      <Field id="cert-note" label="Add a line from the committee (optional)" error={state?.fieldErrors?.note} hint="Shown in everyone's email after the thanks. For example, news about next year.">
        <textarea id="cert-note" name="note" rows={3} maxLength={1500} value={note} onChange={(e) => setNote(e.target.value)} className={inputClass} />
      </Field>

      {preview && (
        <section aria-label="Email preview" className="overflow-hidden rounded-xl border border-navy/15 bg-white">
          <div className="flex items-start justify-between gap-3 border-b border-navy/10 bg-paper p-3">
            <div className="min-w-0 text-sm">
              <p className="text-slate">Preview for {preview.who}</p>
              <p className="font-semibold text-ink">{preview.subject}</p>
            </div>
            <button type="button" onClick={() => setPreview(null)} className="inline-flex min-h-10 min-w-10 items-center justify-center rounded-[3px] text-slate-700 hover:bg-white" aria-label="Close preview">
              <X aria-hidden className="size-5" />
            </button>
          </div>
          <iframe title={`Email preview for ${preview.who}`} srcDoc={preview.html} sandbox="" className="h-[42rem] w-full bg-paper" />
        </section>
      )}

      <section aria-labelledby="cert-recipients" className="rounded-xl border border-navy/15 bg-paper/60">
        <div className="p-4" aria-live="polite">
          <h3 id="cert-recipients" className="font-semibold text-ink">
            {people === null ? (
              <>
                Finding everyone with a certificate <Loader2 aria-label="Loading" className="ml-1 inline size-4 animate-spin text-slate" />
              </>
            ) : (
              `${sending.length} ${sending.length === 1 ? "person" : "people"} will get this`
            )}
          </h3>
          {people !== null && !loadError && <p className="mt-1 text-sm text-slate-700">{all.length ? "Everyone with an issued certificate. Untick anyone you want to leave out." : "Nobody has an issued certificate yet."}</p>}
          {loadError && <p className="mt-1 text-sm font-medium text-danger">{loadError}</p>}
        </div>
        {all.length > 0 && (
          <div className="border-t border-navy/10">
            <div className="flex flex-wrap items-center gap-2 p-3">
              <label htmlFor="cert-search" className="sr-only">
                Search the list
              </label>
              <input
                id="cert-search"
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && e.preventDefault()}
                placeholder="Search by name or email"
                className="min-h-10 min-w-0 flex-1 rounded-[3px] border border-navy/15 bg-white px-3 text-sm"
              />
              {lead && (
                <button type="button" onClick={() => setLead("")} className="min-h-10 px-2 text-sm font-semibold text-electric-600">
                  Show everyone
                </button>
              )}
              {excluded.size > 0 && (
                <button type="button" onClick={() => setExcluded(new Set())} className="min-h-10 px-2 text-sm font-semibold text-electric-600">
                  Tick everyone again
                </button>
              )}
            </div>
            <ul className="max-h-[28rem] divide-y divide-navy/5 overflow-y-auto bg-white">
              {shown.map((p) => {
                const on = !excluded.has(p.email);
                return (
                  <li key={p.email} className={cn("flex items-start gap-3 px-4 py-3", !on && "bg-paper/70")}>
                    <input type="checkbox" checked={on} onChange={() => flip(p.email)} aria-label={`Send to ${p.name}`} className="mt-1 size-4 shrink-0 accent-navy" />
                    <div className="min-w-0 flex-1">
                      <p className={cn("font-medium text-ink", !on && "text-slate line-through")}>{p.name}</p>
                      <p className="break-all text-xs text-slate">
                        {p.email} · leads with {LEAD_LABEL[p.lead].toLowerCase()}
                      </p>
                      {p.attached && (
                        <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-medium text-gold-700">
                          <span className="inline-flex items-center gap-1">
                            <Paperclip aria-hidden className="size-3" /> Certificate attached
                          </span>
                          {p.professional && withLogin && (
                            <span className="inline-flex items-center gap-1">
                              <KeyRound aria-hidden className="size-3" /> {p.noAccount ? "Account made, with login details" : "Login details"}
                            </span>
                          )}
                        </p>
                      )}
                      <ul className="mt-2 flex flex-wrap gap-1" aria-label="Certificates">
                        {p.certificates.map((k, i) => (
                          <li key={k + i} className="rounded-full bg-paper-200 px-2 py-0.5 text-[11px] font-medium text-slate-700">
                            {CERT_KIND_LABEL[k as CertKind]?.one ?? k}
                          </li>
                        ))}
                      </ul>
                    </div>
                    <button
                      type="button"
                      onClick={() => show({ email: p.email })}
                      disabled={previewing !== null}
                      className="inline-flex min-h-10 shrink-0 items-center gap-1 rounded-[3px] px-2 text-sm font-semibold text-electric-600 hover:bg-paper disabled:opacity-60"
                    >
                      {previewing === p.email ? <Loader2 aria-hidden className="size-4 animate-spin" /> : <Eye aria-hidden className="size-4" />}
                      <span className="sr-only sm:not-sr-only">Preview</span>
                    </button>
                  </li>
                );
              })}
              {!shown.length && <li className="px-4 py-6 text-center text-sm text-slate-700">Nobody matches.</li>}
            </ul>
          </div>
        )}
      </section>

      <div className="border-t border-navy/10 pt-5">
        <SendButtons
          test={
            <button name="intent" value="test" disabled={pending || !all.length} className={btn.secondary}>
              Send me a test{lead ? ` (${LEAD_LABEL[lead].toLowerCase()})` : ""}
            </button>
          }
          pending={pending}
          disabled={!sending.length}
          sendDisabled={!released}
          confirming={confirming}
          setConfirming={setConfirming}
          sendLabel={`Send to ${sending.length} ${sending.length === 1 ? "person" : "people"}`}
          confirmLabel={`Yes, send to ${sending.length} ${sending.length === 1 ? "person" : "people"}`}
          scheduleLabel={`Schedule for ${sending.length} ${sending.length === 1 ? "person" : "people"}`}
          confirmNote="Emails can't be recalled. Each person gets their own email; nobody sees anyone else's address."
          state={state}
        />
      </div>
    </form>
  );
}
