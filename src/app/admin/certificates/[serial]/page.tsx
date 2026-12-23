import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { requireAccess } from "@/lib/auth";
import { AdminHeader } from "@/components/admin/ui";
import { Notice } from "@/components/ui/notice";
import { checkSerial } from "@/lib/certificates/serial";
import { getCertEdition, getCertificateBySerial } from "@/lib/certificates/server";
import { certificateFileName, certificateWording } from "@/lib/certificates/kinds";
import { SITE_URL } from "@/lib/site";
import { CertificateStudio } from "@/components/certificates/certificate-studio";

export const metadata: Metadata = { title: "Certificate preview" };
export const dynamic = "force-dynamic";

/** One person's certificate exactly as they'll get it, released or not. */
export default async function CertificatePreviewPage({ params }: { params: Promise<{ serial: string }> }) {
  const raw = decodeURIComponent((await params).serial);
  const { db } = await requireAccess("manage_certificates", `/admin/certificates/${raw}`);
  const checked = checkSerial(raw);
  if (!checked.ok) notFound();
  const [cert, ed] = await Promise.all([getCertificateBySerial(db, checked.serial), getCertEdition()]);
  if (!cert) notFound();
  const w = certificateWording(cert, ed);

  return (
    <div className="space-y-5">
      <AdminHeader
        back={{ href: "/admin/certificates", label: "Certificates" }}
        title={cert.name}
        description={`${w.label}${cert.detail.title ? `: “${cert.detail.title}”` : ""}. Number ${cert.serial}.`}
      />
      {!cert.released && <Notice title="Not released yet">Only people who manage certificates can see this. It&apos;s exactly what {cert.name} will download.</Notice>}
      {!cert.eligible && (
        <Notice tone="warning" title="Not issued">
          {cert.name} wasn&apos;t checked in, or their certificates are held back, so they can&apos;t download this. Use Issue anyway on the certificates page if they should have it.
        </Notice>
      )}
      <CertificateStudio
        admin
        items={[
          {
            serial: cert.serial,
            label: w.label,
            kicker: w.kicker,
            summary: cert.detail.title && cert.kind !== "attendance" ? `“${cert.detail.title}”` : w.summary,
            fileName: certificateFileName(cert, ed.year),
            verifyUrl: `${SITE_URL}/verify/${cert.serial}`,
          },
        ]}
      />
    </div>
  );
}
