import { NextResponse } from "next/server";
import { certificateFontCss } from "@/lib/certificates/render";
import { DESIGN_VERSION } from "@/lib/certificates/route";

export const runtime = "nodejs";
export const dynamic = "force-static";

/** The certificate fonts (SIL Open Font Licence), fetched once by browsers drawing certificates. ?v= changes with the design. */
export function GET() {
  return new NextResponse(certificateFontCss(), {
    headers: { "Content-Type": "text/css; charset=utf-8", "Cache-Control": "public, max-age=31536000, immutable", "X-Design": DESIGN_VERSION },
  });
}
