import type { Metadata } from "next";
import Link from "next/link";
import { Award, Clock, MessagesSquare, ShieldCheck } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { getCertEdition, getMyCertificates } from "@/lib/certificates/server";
import { certificateFileName, certificateWording, linkedInUrl } from "@/lib/certificates/kinds";
import { SITE_URL } from "@/lib/site";
import { CertificateStudio, type StudioCertificate } from "@/components/certificates/certificate-studio";
import { NameEditor } from "@/components/certificates/name-editor";
import { Notice } from "@/components/ui/notice";

export const metadata: Metadata = { title: "Certificates" };
export const dynamic = "force-dynamic";

/**
 * Someone's certificates: once they're released, each one to turn over in
 * 3D, download, print, add to LinkedIn or have checked. Before then, what's
 * coming and a chance to check how their name will be printed.
 */
export default async function CertificatesPage() {
  const { db, profile } = await requireUser("/portal/certificates");
  const [mine, ed] = await Promise.all([getMyCertificates(db), getCertEdition()]);
  const manager = profile.access.owner || profile.access.can.manage_certificates;
  const eligible = mine.items.filter((c) => c.eligible);
  const ready = eligible.filter((c) => c.serial);
  const printed = mine.items[0]?.name || mine.certificateName || profile.fullName || "";

  const studio: StudioCertificate[] = ready.map((c) => {
    const w = certificateWording(c, ed);
    const issued = new Date(c.issuedAt ?? ed.date);
    const verifyUrl = `${SITE_URL}/verify/${c.serial}`;
    return {
      serial: c.serial!,
      label: w.label,
      kicker: w.kicker,
      summary: c.detail.title && c.kind !== "attendance" ? `“${c.detail.title}”` : w.summary,
      fileName: certificateFileName(c, ed.year),
      linkedIn: linkedInUrl(c, w.label === "Certificate of Attendance" ? `Certificate of Attendance: INSPIRE Lincoln ${ed.year}` : `${w.label}: INSPIRE Lincoln ${ed.year}`, { year: issued.getUTCFullYear(), month: issued.getUTCMonth() + 1 }, verifyUrl),
      verifyUrl,
    };
  });

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <p className="eyebrow flex items-center gap-1.5 text-electric-600">
            <Award aria-hidden className="size-3.5" /> INSPIRE {ed.year}
          </p>
          <h1 className="mt-1 font-display text-3xl leading-tight text-ink sm:text-4xl">{studio.length > 1 ? "Your certificates" : "Your certificate"}</h1>
          <p className="mt-1 max-w-2xl text-sm text-slate-700 sm:text-base">
            {studio.length
              ? "Signed by the conference chairs, numbered, and ready to download, print and share."
              : "Certificates go to everyone who was checked in on the day."}
          </p>
        </div>
        {manager && (
          <Link href="/admin/certificates" className="tap inline-flex min-h-11 items-center gap-2 rounded-full border border-navy/15 bg-white px-4 font-ui text-sm font-semibold text-ink">
            <ShieldCheck aria-hidden className="size-4 text-electric-600" /> Everyone&apos;s certificates
          </Link>
        )}
      </header>

      {!mine.ready ? (
        <Notice tone="warning" title="Certificates aren't set up yet">
          Please check back soon.
        </Notice>
      ) : studio.length > 0 ? (
        <>
          <CertificateStudio items={studio} />
          <NameEditor printed={printed} custom={mine.certificateName} accountName={profile.fullName} />
        </>
      ) : !mine.released && eligible.length > 0 ? (
        <>
          <section className="relative isolate overflow-hidden rounded-2xl bg-midnight p-6 text-paper sm:p-8">
            <div aria-hidden className="cert-stage-light absolute inset-0 -z-10" />
            <span className="icon-chip bg-gold/20 text-gold-300">
              <Clock aria-hidden className="size-5" />
            </span>
            <h2 className="mt-3 font-display text-2xl leading-tight sm:text-3xl">{eligible.length > 1 ? "Your certificates are on their way" : "Your certificate is on its way"}</h2>
            <p className="mt-2 max-w-xl text-sm text-paper/80 sm:text-base">We&apos;ll email you as soon as they&apos;re ready to download. You&apos;ll receive:</p>
            <ul className="mt-4 grid gap-2 sm:grid-cols-2">
              {eligible.map((c) => {
                const w = certificateWording(c, ed);
                return (
                  <li key={`${c.kind}-${c.ref}`} className="rounded-xl bg-white/[0.06] p-3 ring-1 ring-white/10">
                    <span className="block font-ui text-[0.65rem] font-semibold uppercase tracking-[0.16em] text-gold-300">{w.kicker}</span>
                    <span className="block font-display text-lg leading-snug">{w.label}</span>
                  </li>
                );
              })}
            </ul>
          </section>
          <NameEditor printed={printed} custom={mine.certificateName} accountName={profile.fullName} />
        </>
      ) : mine.items.length > 0 && !mine.checkedIn ? (
        <section className="rounded-2xl border border-navy/10 bg-white p-5 sm:p-6">
          <h2 className="font-display text-2xl leading-tight text-ink">We don&apos;t have you checked in</h2>
          <p className="mt-2 max-w-2xl text-sm text-slate-700 sm:text-base">
            Certificates go to everyone who was checked in at registration on {new Date(`${ed.date}T12:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "long", timeZone: "UTC" })}. If you were there but weren&apos;t scanned in, tell us and we&apos;ll put it right.
          </p>
          <Link href="/portal/enquiries?topic=request" className="tap mt-4 inline-flex min-h-12 items-center gap-2 rounded-full bg-navy px-5 font-ui text-sm font-semibold text-paper">
            <MessagesSquare aria-hidden className="size-4" /> I was there: ask the committee
          </Link>
        </section>
      ) : (
        <section className="rounded-2xl border border-navy/10 bg-white p-5 sm:p-6">
          <h2 className="font-display text-2xl leading-tight text-ink">No certificate on your account</h2>
          <p className="mt-2 max-w-2xl text-sm text-slate-700 sm:text-base">
            If you think you should have one, for attending, presenting, judging, speaking or leading a workshop, let us know.
          </p>
          <Link href="/portal/enquiries?topic=request" className="tap mt-4 inline-flex min-h-12 items-center gap-2 rounded-full bg-navy px-5 font-ui text-sm font-semibold text-paper">
            <MessagesSquare aria-hidden className="size-4" /> Ask the committee
          </Link>
        </section>
      )}
    </div>
  );
}
