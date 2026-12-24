import { NextResponse, type NextRequest } from "next/server";
import { createHash } from "node:crypto";
import { renderCertificateSvg } from "@/lib/certificates/render";
import { checkSerial } from "@/lib/certificates/serial";
import { getCertEdition, verifyCertificate } from "@/lib/certificates/server";
import { DESIGN_VERSION } from "@/lib/certificates/route";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/**
 * The certificate as anyone checking its number sees it: exactly as printed,
 * with "Verified copy" across it so it can't stand in for the original. Only
 * for a valid number once certificates are released; the same as what
 * verify_certificate already shows, drawn. Without its fonts, which the page
 * adds from /certificates/fonts.css. ?layer=foil and ?layer=back are for the
 * 3D view, as on the holder's own.
 */
export async function GET(req: NextRequest, ctx: { params: Promise<{ serial: string }> }) {
  const checked = checkSerial(decodeURIComponent((await ctx.params).serial).slice(0, 60));
  if (!checked.ok) return new NextResponse("Not found", { status: 404 });
  const [result, ed] = await Promise.all([verifyCertificate(checked.serial), getCertEdition()]);
  if (result.status !== "valid") return new NextResponse("Not found", { status: 404 });
  const cert = { parts: result.parts, positions: result.positions, name: result.name, serial: result.serial };
  const asked = req.nextUrl.searchParams.get("layer");
  const layer = asked === "foil" || asked === "back" ? asked : "colour";
  const etag = `"${createHash("sha256").update(JSON.stringify([DESIGN_VERSION, "verify", layer, cert, ed])).digest("base64url").slice(0, 24)}"`;
  const headers = {
    ETag: etag,
    // Short, so a withdrawn certificate stops showing soon after.
    "Cache-Control": "public, max-age=0, s-maxage=300, must-revalidate",
    "X-Robots-Tag": "noindex",
    "Content-Security-Policy": "default-src 'none'; img-src data:; style-src 'unsafe-inline'; font-src data:",
  };
  if (req.headers.get("if-none-match") === etag) return new NextResponse(null, { status: 304, headers });
  const svg = renderCertificateSvg(cert, ed, { layer, fonts: "none", watermark: layer === "colour" ? `VERIFIED COPY · ${result.serial}` : undefined });
  return new NextResponse(svg, { headers: { ...headers, "Content-Type": "image/svg+xml; charset=utf-8" } });
}
