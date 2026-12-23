import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { checkSerial } from "@/lib/certificates/serial";
import { getCertEdition } from "@/lib/certificates/server";
import { VerifyView } from "@/components/certificates/verify-view";

export const metadata: Metadata = {
  title: "Check a certificate",
  description: "Confirm that an INSPIRE Lincoln conference certificate is genuine.",
  alternates: { canonical: "/verify" },
};

/** The form. A number sent from it goes to its own page, /verify/<number>, which is the link printed and shared. */
export default async function VerifyPage({ searchParams }: { searchParams: Promise<{ n?: string }> }) {
  const { n } = await searchParams;
  const entered = (n ?? "").slice(0, 60);
  const checked = entered ? checkSerial(entered) : null;
  if (checked?.ok) redirect(`/verify/${checked.serial}`);
  return <VerifyView entered={entered} result={null} ed={await getCertEdition()} invalid={checked && !checked.ok ? checked.reason : undefined} />;
}
