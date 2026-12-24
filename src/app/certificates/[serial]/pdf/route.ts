import { NextResponse, after, type NextRequest } from "next/server";
import { recordContentEvent } from "@/lib/metrics/content-events";
import { certificateFileName } from "@/lib/certificates/kinds";
import { renderCertificatePdf } from "@/lib/certificates/pdf";
import { PRIVATE_CACHE, certificateEtag, certificateForRequest } from "@/lib/certificates/route";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 30;

/**
 * A certificate as a print-ready PDF. ?download=1 saves it; otherwise it
 * opens in the browser's PDF viewer.
 */
export async function GET(req: NextRequest, ctx: { params: Promise<{ serial: string }> }) {
  const found = await certificateForRequest((await ctx.params).serial);
  if (found instanceof NextResponse) return found;
  const { cert, ed } = found;
  const etag = certificateEtag(cert, ed, "pdf");
  const name = certificateFileName(cert, ed.year);
  const download = Boolean(req.nextUrl.searchParams.get("download"));
  // Counted for Release metrics when it's the owner's own (the database checks).
  after(() => recordContentEvent(req, { item: "certificate", action: download ? "download" : "print", serial: cert.serial }));
  const disposition = `${download ? "attachment" : "inline"}; filename="${name}"; filename*=UTF-8''${encodeURIComponent(name)}`;
  if (req.headers.get("if-none-match") === etag) return new NextResponse(null, { status: 304, headers: { ETag: etag, "Cache-Control": PRIVATE_CACHE } });
  const pdf = await renderCertificatePdf(cert, ed);
  return new NextResponse(new Uint8Array(pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": disposition,
      "Content-Length": String(pdf.length),
      "Cache-Control": PRIVATE_CACHE,
      ETag: etag,
      "X-Robots-Tag": "noindex",
    },
  });
}
