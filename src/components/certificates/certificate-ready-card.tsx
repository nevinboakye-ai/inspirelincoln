import type { requireUser } from "@/lib/auth";
import { getCertEdition, getMyCertificates } from "@/lib/certificates/server";
import { certificateWording } from "@/lib/certificates/kinds";
import { CertificateReady } from "@/components/certificates/certificate-ready";

type SupabaseClient = Awaited<ReturnType<typeof requireUser>>["db"];

/**
 * "Your certificate is ready", for My Hub: shown once certificates are
 * released and theirs is issued. The site owner sees it before release too,
 * marked as a preview.
 */
export async function CertificateReadyCard({ db, owner = false }: { db: SupabaseClient; owner?: boolean }) {
  const [mine, ed] = await Promise.all([getMyCertificates(db), getCertEdition()]);
  const c = mine.certificate;
  if (!c?.eligible || !c.serial || !(mine.released || owner)) return null;
  const w = certificateWording(c, ed);
  return <CertificateReady serial={c.serial} label={w.label} summary={w.title ? `“${w.title}”` : null} preview={!mine.released} />;
}
