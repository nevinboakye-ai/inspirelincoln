import { NextResponse, type NextRequest } from "next/server";
import { renderCertificateSvg } from "@/lib/certificates/render";
import { PRIVATE_CACHE, certificateEtag, certificateForRequest } from "@/lib/certificates/route";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/**
 * A certificate as SVG, for drawing on screen and in 3D. Every letter is
 * drawn as a shape, so it is complete the moment the browser decodes it.
 * ?layer=foil gives the gold-foil map the 3D view uses for shine, and
 * ?layer=back the reverse of the paper.
 */
export async function GET(req: NextRequest, ctx: { params: Promise<{ serial: string }> }) {
  const found = await certificateForRequest((await ctx.params).serial);
  if (found instanceof NextResponse) return found;
  const { cert, ed } = found;
  const asked = req.nextUrl.searchParams.get("layer");
  const layer = asked === "foil" || asked === "back" ? asked : "colour";
  const etag = certificateEtag(cert, ed, `svg-${layer}`);
  if (req.headers.get("if-none-match") === etag) return new NextResponse(null, { status: 304, headers: { ETag: etag, "Cache-Control": PRIVATE_CACHE } });
  const svg = renderCertificateSvg(cert, ed, { layer, fonts: "outline" });
  return new NextResponse(svg, {
    headers: {
      "Content-Type": "image/svg+xml; charset=utf-8",
      "Cache-Control": PRIVATE_CACHE,
      ETag: etag,
      "X-Robots-Tag": "noindex",
      // Shown only as an image: nothing inside it may run.
      "Content-Security-Policy": "default-src 'none'; img-src data:; style-src 'unsafe-inline'; font-src data:",
    },
  });
}
