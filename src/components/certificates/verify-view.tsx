import { BadgeCheck, CircleHelp, Clock, ShieldAlert } from "lucide-react";
import { PageHero } from "@/components/layout/page-hero";
import { certificateWording, conferenceName, formatCertDate, type CertEdition } from "@/lib/certificates/kinds";
import type { Verification } from "@/lib/certificates/server";
import { cn } from "@/lib/cn";
import { CertificateStudio } from "./certificate-studio";

/**
 * The public page that confirms a certificate is genuine: type the number
 * printed at the foot of the certificate and see who it was issued to and
 * what for, exactly as printed.
 */
export function VerifyView({ entered, result, ed, invalid }: { entered: string; result: Verification | null; ed: CertEdition; invalid?: "format" | "check" }) {
  return (
    <>
      <PageHero
        size="compact"
        eyebrow="Certificates"
        title={
          <>
            Check a <em className="text-gold-300">certificate</em>
          </>
        }
        intro={`Every certificate from the ${conferenceName(ed.year)} carries its own number. Enter it to confirm the certificate is genuine.`}
      />
      <div className={cn("container-page space-y-6 py-8 sm:py-12", result?.status === "valid" ? "max-w-4xl" : "max-w-3xl")}>
        <form action="/verify" method="get" className="rounded-2xl border border-navy/10 bg-white p-5 shadow-[var(--shadow-soft)] sm:p-6">
          <label htmlFor="n" className="block font-ui text-sm font-semibold text-ink">
            Certificate number
          </label>
          <p id="n-hint" className="mt-0.5 text-sm text-slate-700">
            At the foot of the certificate, for example IL26-ATT-K7MQ-2XRPH.
          </p>
          <div className="mt-3 flex flex-col gap-2 sm:flex-row">
            <input
              id="n"
              name="n"
              defaultValue={entered}
              required
              autoComplete="off"
              autoCapitalize="characters"
              spellCheck={false}
              aria-describedby="n-hint"
              aria-invalid={Boolean(invalid)}
              placeholder="IL26-XXX-XXXX-XXXXX"
              className="min-h-12 flex-1 rounded-lg border border-navy/20 bg-white px-3 font-ui text-base uppercase tracking-wider text-ink placeholder:normal-case placeholder:tracking-normal placeholder:text-slate/60 focus:border-electric focus:outline-none focus:ring-2 focus:ring-electric/30"
            />
            <button type="submit" className="tap inline-flex min-h-11 items-center justify-center rounded-full bg-navy px-6 font-ui text-sm font-semibold text-paper hover:bg-navy-700">
              Check
            </button>
          </div>
        </form>

        {invalid && (
          <Result tone="warn" icon={CircleHelp} title="That doesn't look like a certificate number">
            {invalid === "check"
              ? "One of the characters doesn't match. Please check it against the certificate: numbers never use the letters I or O, or the digits 0 or 1."
              : "Certificate numbers look like IL26-ATT-K7MQ-2XRPH. Please check it and try again."}
          </Result>
        )}

        {result?.status === "valid" && <Valid result={result} ed={ed} />}
        {result?.status === "not_found" && (
          <Result tone="bad" icon={ShieldAlert} title="No certificate has this number">
            Please check the number against the certificate. If it&apos;s right, this certificate wasn&apos;t issued by INSPIRE Lincoln.
          </Result>
        )}
        {result?.status === "withdrawn" && (
          <Result tone="bad" icon={ShieldAlert} title="This certificate is no longer valid">
            It was issued but has since been withdrawn by the conference committee.
          </Result>
        )}
        {result?.status === "not_released" && (
          <Result tone="warn" icon={Clock} title="Certificates haven't been issued yet">
            Please try again once the {ed.year} certificates have been released.
          </Result>
        )}
        {result?.status === "unavailable" && (
          <Result tone="warn" icon={Clock} title="We couldn't check just now">
            Please try again in a few minutes.
          </Result>
        )}
      </div>
    </>
  );
}

function Valid({ result, ed }: { result: Extract<Verification, { status: "valid" }>; ed: CertEdition }) {
  const w = certificateWording(result, ed);
  const workshops = result.parts.filter((p) => p.kind === "workshop").map((p) => p.detail.title).filter(Boolean);
  const rows: [string, string][] = [
    ["Issued to", result.name],
    ["Certificate", w.label],
    ["Roles", w.summary],
    ...(w.title ? [["For", `“${w.title}”`] as [string, string]] : []),
    ...(workshops.length ? [[workshops.length > 1 ? "Workshops" : "Workshop", workshops.map((t) => `“${t}”`).join(", ")] as [string, string]] : []),
    ["Conference", `${conferenceName(ed.year)}, ${ed.venueName}, ${ed.venueInstitution}`],
    ["Held on", formatCertDate(ed.date)],
    ["Number", result.serial],
  ];
  return (
    <section aria-live="polite" className="overflow-hidden rounded-2xl border border-success/25 bg-white shadow-[var(--shadow-soft)]">
      <div className="flex items-center gap-3 bg-success/[0.07] px-5 py-4 sm:px-6">
        <BadgeCheck aria-hidden className="size-7 shrink-0 text-success" />
        <div>
          <h2 className="font-display text-xl leading-tight text-ink">Genuine certificate</h2>
          <p className="text-sm text-slate-700">Issued by INSPIRE Lincoln. Check the details match the certificate in front of you.</p>
        </div>
      </div>
      {/* The certificate itself, view only, to compare with the one in front of you. */}
      <div className="border-b border-navy/[0.07] p-3 sm:p-4">
        <CertificateStudio
          source="verify"
          items={[{ serial: result.serial, label: w.label, kicker: w.kicker, summary: w.summary, fileName: "", verifyUrl: "" }]}
        />
        <p className="mt-3 px-1 text-xs leading-relaxed text-slate-700 sm:text-sm">
          The certificate exactly as issued, marked &ldquo;Verified copy&rdquo; so it can&apos;t stand in for the original, which only {result.name} has. Turn it over, zoom in to the fine print, or switch to flat.
        </p>
      </div>
      <dl className="divide-y divide-navy/[0.07] px-5 sm:px-6">
        {rows.map(([k, v]) => (
          <div key={k} className="grid gap-0.5 py-3 sm:grid-cols-[9rem_1fr] sm:gap-4">
            <dt className="font-ui text-xs font-semibold uppercase tracking-[0.14em] text-slate">{k}</dt>
            <dd className={cn("text-ink", k === "Issued to" && "font-display text-xl italic", k === "Number" && "font-ui font-semibold tracking-wider text-navy")}>{v}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

function Result({ tone, icon: Icon, title, children }: { tone: "bad" | "warn"; icon: typeof BadgeCheck; title: string; children: React.ReactNode }) {
  return (
    <section aria-live="polite" className={cn("flex gap-3 rounded-2xl border bg-white p-5 sm:p-6", tone === "bad" ? "border-danger/25" : "border-warning/25")}>
      <Icon aria-hidden className={cn("size-6 shrink-0", tone === "bad" ? "text-danger" : "text-warning")} />
      <div>
        <h2 className="font-display text-xl leading-tight text-ink">{title}</h2>
        <p className="mt-1 text-sm text-slate-700">{children}</p>
      </div>
    </section>
  );
}
