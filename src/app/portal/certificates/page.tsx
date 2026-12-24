import type { Metadata } from "next";
import Link from "next/link";
import { Award, Clock, MessagesSquare, ShieldCheck } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { getCertEdition, getMyCertificates } from "@/lib/certificates/server";
import { certificateFileName, certificateWording, linkedInUrl } from "@/lib/certificates/kinds";
import { SITE_URL } from "@/lib/site";
import { CertificateStudio, type StudioCard, type StudioCertificate } from "@/components/certificates/certificate-studio";
import { delegateCardForScreen, getMyDelegateCard } from "@/lib/delegate-card/server";
import { cardPath } from "@/lib/card";
import { NameEditor } from "@/components/certificates/name-editor";
import { Notice } from "@/components/ui/notice";
import { FollowLinkedIn } from "@/components/ui/follow-linkedin";

export const metadata: Metadata = { title: "Certificates" };
export const dynamic = "force-dynamic";

/**
 * Someone's certificates: once they're released, each one to turn over in
 * 3D, download, print, add to LinkedIn or have checked. Before then, what's
 * coming and a chance to check how their name will be printed.
 */
export default async function CertificatesPage({ searchParams }: { searchParams: Promise<{ view?: string }> }) {
  const current = await requireUser("/portal/certificates");
  const { db, profile } = current;
  const [mine, ed, sp, card] = await Promise.all([
    getMyCertificates(db),
    getCertEdition(),
    searchParams,
    // Their Delegate Card, kept beside the certificate. Never stops the page loading.
    getMyDelegateCard(current)
      .then(async (c): Promise<StudioCard | null> => {
        if (!c) return null;
        const { qr, photo } = await delegateCardForScreen(db, c);
        return {
          year: c.year,
          theme: c.theme,
          name: c.name,
          detail: c.detail,
          roles: c.roles,
          dateLabel: c.dateLabel,
          venue: c.venue,
          qr,
          reference: c.reference,
          checkedIn: c.checkedIn,
          shared: c.shared,
          previewHref: c.shared ? cardPath(c.code) : null,
          photo,
          uniLogo: c.uniLogo,
        };
      })
      .catch(() => null),
  ]);
  const view = sp.view === "card" && card ? "card" : "certificate";
  const manager = profile.access.owner || profile.access.can.manage_certificates;
  const c = mine.certificate;
  const w = c ? certificateWording(c, ed) : null;
  const printed = c?.name || mine.certificateName || profile.fullName || "";

  const studio: StudioCertificate[] = [];
  if (c?.eligible && c.serial && w) {
    const issued = new Date(c.issuedAt ?? ed.date);
    const verifyUrl = `${SITE_URL}/verify/${c.serial}`;
    studio.push({
      serial: c.serial,
      label: w.label,
      kicker: w.kicker,
      summary: w.title ? `“${w.title}”` : w.summary,
      fileName: certificateFileName(c, ed.year),
      linkedIn: linkedInUrl(c, `${w.label}: INSPIRE Lincoln ${ed.year}`, { year: issued.getUTCFullYear(), month: issued.getUTCMonth() + 1 }, verifyUrl),
      verifyUrl,
    });
  }

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <p className="eyebrow flex items-center gap-1.5 text-electric-600">
            <Award aria-hidden className="size-3.5" /> INSPIRE {ed.year}
          </p>
          <h1 className="mt-1 font-display text-3xl leading-tight text-ink sm:text-4xl">Your certificate</h1>
          <p className="mt-1 max-w-2xl text-sm text-slate-700 sm:text-base">
            {studio.length
              ? "Signed by the conference chairs, numbered, and ready to download, print and share."
              : "One certificate for each person who took part, naming every role they played on the day."}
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
          <CertificateStudio items={studio} card={card} initialView={view} />
          <FollowLinkedIn variant="note" />
          <NameEditor printed={printed} custom={mine.certificateName} requested={mine.certificateNameRequested} accountName={profile.fullName} />
        </>
      ) : !mine.released && c?.eligible && w ? (
        <>
          <section className="relative isolate overflow-hidden rounded-2xl bg-midnight p-6 text-paper sm:p-8">
            <div aria-hidden className="cert-stage-light absolute inset-0 -z-10" />
            <span className="icon-chip bg-gold/20 text-gold-300">
              <Clock aria-hidden className="size-5" />
            </span>
            <h2 className="mt-3 font-display text-2xl leading-tight sm:text-3xl">Your certificate is on its way</h2>
            <p className="mt-2 max-w-xl text-sm text-paper/80 sm:text-base">We&apos;ll email you as soon as it&apos;s ready to download. It will read:</p>
            <div className="mt-4 rounded-xl bg-white/[0.06] p-4 ring-1 ring-white/10">
              <span className="block font-ui text-[0.65rem] font-semibold uppercase tracking-[0.16em] text-gold-300">{w.kicker}</span>
              <span className="block font-display text-lg leading-snug">{w.label}</span>
              {w.title && <span className="mt-1 block text-sm italic text-paper/80">“{w.title}”</span>}
            </div>
          </section>
          <NameEditor printed={printed} custom={mine.certificateName} requested={mine.certificateNameRequested} accountName={profile.fullName} />
        </>
      ) : c && !c.eligible && !mine.checkedIn ? (
        <section className="rounded-2xl border border-navy/10 bg-white p-5 sm:p-6">
          <h2 className="font-display text-2xl leading-tight text-ink">We don&apos;t have you checked in</h2>
          <p className="mt-2 max-w-2xl text-sm text-slate-700 sm:text-base">
            Certificates go to everyone who was checked in at registration on {new Date(`${ed.date}T12:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "long", timeZone: "UTC" })}. If you were there but weren&apos;t scanned in, tell us and we&apos;ll put it right.
          </p>
          <Link href="/portal/enquiries?topic=request" className="tap mt-4 inline-flex min-h-11 items-center gap-2 rounded-full bg-navy px-5 font-ui text-sm font-semibold text-paper">
            <MessagesSquare aria-hidden className="size-4" /> I was there: ask the committee
          </Link>
        </section>
      ) : (
        <section className="rounded-2xl border border-navy/10 bg-white p-5 sm:p-6">
          <h2 className="font-display text-2xl leading-tight text-ink">No certificate on your account</h2>
          <p className="mt-2 max-w-2xl text-sm text-slate-700 sm:text-base">
            If you think you should have one, for attending, presenting, judging, speaking or leading a workshop, let us know.
          </p>
          <Link href="/portal/enquiries?topic=request" className="tap mt-4 inline-flex min-h-11 items-center gap-2 rounded-full bg-navy px-5 font-ui text-sm font-semibold text-paper">
            <MessagesSquare aria-hidden className="size-4" /> Ask the committee
          </Link>
        </section>
      )}

      {card && studio.length === 0 && (
        <CertificateStudio items={[]} card={card} initialView="card" />
      )}
    </div>
  );
}
