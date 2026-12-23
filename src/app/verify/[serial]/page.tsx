import type { Metadata } from "next";
import { checkSerial } from "@/lib/certificates/serial";
import { getCertEdition, verifyCertificate } from "@/lib/certificates/server";
import { VerifyView } from "@/components/certificates/verify-view";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Check a certificate",
  // Each person's page stays out of search results.
  robots: { index: false, follow: false },
};

/** The result for one certificate number: the link on LinkedIn and on the back of the certificate. */
export default async function VerifySerialPage({ params }: { params: Promise<{ serial: string }> }) {
  const raw = decodeURIComponent((await params).serial).slice(0, 60);
  const checked = checkSerial(raw);
  const [ed, result] = await Promise.all([getCertEdition(), checked.ok ? verifyCertificate(checked.serial) : Promise.resolve(null)]);
  return <VerifyView entered={checked.ok ? checked.serial : raw} result={result} ed={ed} invalid={checked.ok ? undefined : checked.reason} />;
}
