import "server-only";
import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { checkSerial } from "./serial";
import { getCertEdition, getCertificateBySerial, type SerialCertificate } from "./server";
import type { CertEdition } from "./kinds";

/** Bump when the design changes, so browsers fetch certificates again. */
export const DESIGN_VERSION = "2026-12-v16";

/**
 * The certificate a download link points at, if the person asking may have
 * it: its owner once certificates are released, the committee at any time.
 */
export async function certificateForRequest(raw: string): Promise<{ cert: SerialCertificate; ed: CertEdition } | NextResponse> {
  const checked = checkSerial(decodeURIComponent(raw));
  if (!checked.ok) return new NextResponse("That isn't a certificate number", { status: 404 });
  const current = await getCurrentUser();
  if (!current) return new NextResponse("Please sign in to download your certificate", { status: 401 });
  const [cert, ed] = await Promise.all([getCertificateBySerial(current.db, checked.serial), getCertEdition()]);
  if (!cert) return new NextResponse("Certificate not found", { status: 404 });
  return { cert, ed };
}

/** A tag that changes whenever anything printed on the certificate does. */
export function certificateEtag(cert: SerialCertificate, ed: CertEdition, extra: string) {
  const h = createHash("sha256")
    .update(JSON.stringify([DESIGN_VERSION, extra, cert.serial, cert.kind, cert.name, cert.parts, cert.positions, ed]))
    .digest("base64url")
    .slice(0, 24);
  return `"${h}"`;
}

/** Private to the person: the browser may keep it but must check it's still current. */
export const PRIVATE_CACHE = "private, no-cache";
