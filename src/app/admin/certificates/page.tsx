import type { Metadata } from "next";
import Link from "next/link";
import { Download, LineChart, Mail, ShieldCheck } from "lucide-react";
import { requireAccess } from "@/lib/auth";
import { AdminHeader, btn } from "@/components/admin/ui";
import { Notice } from "@/components/ui/notice";
import { ACCOUNT_TYPE_LABEL } from "@/lib/accounts";
import { getCertEdition, getCertificateNameRequests, getCertificatesBoard } from "@/lib/certificates/server";
import { CertificateNameRequests } from "@/components/admin/certificate-name-requests";
import { recognitionOf, isExecCommittee, supportTeamOf, CERT_KINDS, CERT_KIND_LABEL, certificateWording } from "@/lib/certificates/kinds";
import { getSwitches } from "@/lib/switches";
import { CertificateBoard, type BoardPerson } from "@/components/admin/certificate-board";
import { ReleaseControl } from "@/components/admin/certificate-release";

export const metadata: Metadata = { title: "Certificates" };
export const dynamic = "force-dynamic";

/**
 * Everyone's certificates, before and after they're released: who gets
 * which, who wasn't checked in, previews and downloads, issuing or holding
 * back by hand, and the release switch.
 */
export default async function CertificatesAdminPage() {
  const { db } = await requireAccess("manage_certificates", "/admin/certificates");
  const [board, ed, switches, nameRequests] = await Promise.all([getCertificatesBoard(db), getCertEdition(), getSwitches(), getCertificateNameRequests(db)]);
  const released = switches.certificates;

  // One certificate per person.
  const list: BoardPerson[] = board.rows.map((r) => {
    const w = certificateWording(r, ed);
    return {
      holder: r.holder,
      userId: r.userId,
      name: r.name,
      accountName: r.accountName,
      email: r.email,
      roles: r.roles.map((t) => ACCOUNT_TYPE_LABEL[t] ?? t),
      checkedInAt: r.checkedInAt,
      overrideInclude: r.overrideInclude,
      overrideNote: r.overrideNote,
      overrideName: r.overrideName,
      overridePositions: r.overridePositions,
      recognition: recognitionOf(r.parts),
      noTeam: r.parts.some((x) => x.kind === "committee" && !isExecCommittee(x.detail) && !supportTeamOf(x.detail)),
      needsCheckIn: r.needsCheckIn,
      eligible: r.eligible,
      kinds: [...new Set(r.parts.map((x) => x.kind))],
      positions: r.positions,
      serial: r.serial,
      label: w.label,
      kicker: w.kicker,
      title: w.title,
    };
  });
  const issued = list.filter((p) => p.eligible);
  const counts = CERT_KINDS.map((k) => ({ kind: k, label: CERT_KIND_LABEL[k].many, n: issued.filter((p) => p.kinds.includes(k)).length })).filter((c) => c.n > 0);
  const notIn = list.filter((p) => !p.eligible && p.overrideInclude !== false).length;

  return (
    <div>
      <AdminHeader
        title="Certificates"
        description={
          <>
            One certificate per person, naming every part they played. Delegates and presenters need to have been checked in; judges, speakers, workshop leads and the organising committee don&apos;t. Workshop leads and speakers without an account are included from the website. You can see and download anyone&apos;s, released or not, and change someone&apos;s by hand.
          </>
        }
        actions={
          <>
            <Link href="/admin/release-metrics" className={btn.secondary}>
              <LineChart aria-hidden className="size-4" /> Who&apos;s opened them
            </Link>
            <Link href="/admin/email#certificates" className={btn.secondary}>
              <Mail aria-hidden className="size-4" /> Email everyone
            </Link>
            <Link href="/admin/certificates/export" prefetch={false} className={btn.secondary}>
              <Download aria-hidden className="size-4" /> List (CSV)
            </Link>
            <Link href="/verify" className={btn.secondary} target="_blank">
              <ShieldCheck aria-hidden className="size-4" /> Check page
            </Link>
          </>
        }
      />

      {!board.ready ? (
        <Notice tone="warning" title="Certificates aren't set up yet">
          Run <code>supabase/migrations/20261231000000_certificates.sql</code> and then <code>20261231100000_certificates_one_per_person.sql</code> in the Supabase SQL editor, then reload this page.
        </Notice>
      ) : board.error ? (
        <Notice tone="warning" title="Couldn't load certificates">
          {board.error}
        </Notice>
      ) : (
        <div className="space-y-6">
          <CertificateNameRequests requests={nameRequests} />
          <ReleaseControl released={released} certificates={issued.length} notCheckedIn={notIn} counts={counts} />
          <CertificateBoard people={list} released={released} />
        </div>
      )}
    </div>
  );
}
