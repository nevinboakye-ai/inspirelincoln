import type { Metadata } from "next";
import Link from "next/link";
import { Download, Mail, ShieldCheck } from "lucide-react";
import { requireAccess } from "@/lib/auth";
import { AdminHeader, btn } from "@/components/admin/ui";
import { Notice } from "@/components/ui/notice";
import { ACCOUNT_TYPE_LABEL } from "@/lib/accounts";
import { getCertEdition, getCertificatesBoard } from "@/lib/certificates/server";
import { CERT_KINDS, CERT_KIND_LABEL, certificateWording } from "@/lib/certificates/kinds";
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
  const [board, ed, switches] = await Promise.all([getCertificatesBoard(db), getCertEdition(), getSwitches()]);
  const released = switches.certificates;

  // One entry per person, with their certificates in order.
  const people = new Map<string, BoardPerson>();
  for (const r of board.rows) {
    let p = people.get(r.userId);
    if (!p) {
      p = {
        userId: r.userId,
        name: r.name,
        accountName: r.accountName,
        email: r.email,
        roles: r.roles.map((t) => ACCOUNT_TYPE_LABEL[t] ?? t),
        checkedInAt: r.checkedInAt,
        overrideInclude: r.overrideInclude,
        overrideNote: r.overrideNote,
        eligible: r.eligible,
        certs: [],
      };
      people.set(r.userId, p);
    }
    const w = certificateWording(r, ed);
    p.certs.push({ kind: r.kind, ref: r.ref, serial: r.serial, label: w.label, kicker: w.kicker, title: r.detail.title ?? null });
  }
  const list = [...people.values()];
  const issued = list.filter((p) => p.eligible);
  const counts = CERT_KINDS.map((k) => ({ kind: k, label: CERT_KIND_LABEL[k].many, n: issued.reduce((t, p) => t + p.certs.filter((c) => c.kind === k).length, 0) })).filter((c) => c.n > 0);
  const total = counts.reduce((t, c) => t + c.n, 0);
  const notIn = list.filter((p) => !p.eligible && p.overrideInclude !== false).length;

  return (
    <div>
      <AdminHeader
        title="Certificates"
        description={
          <>
            Certificates go to everyone checked in on the day, for each part they played, and to the whole organising committee. You can see and download anyone&apos;s, released or not, and issue or hold back someone&apos;s by hand.
          </>
        }
        actions={
          <>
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
          Run <code>supabase/migrations/20261231000000_certificates.sql</code> in the Supabase SQL editor, then reload this page.
        </Notice>
      ) : board.error ? (
        <Notice tone="warning" title="Couldn't load certificates">
          {board.error}
        </Notice>
      ) : (
        <div className="space-y-6">
          <ReleaseControl released={released} people={issued.length} certificates={total} notCheckedIn={notIn} counts={counts} />
          <CertificateBoard people={list} released={released} />
        </div>
      )}
    </div>
  );
}
