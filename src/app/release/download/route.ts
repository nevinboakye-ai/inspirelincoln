import { NextResponse, after, type NextRequest } from "next/server";
import type { BookletManifest } from "@/components/release/flipbook-engine";
import { recordContentEvent } from "@/lib/metrics/content-events";
import booklet from "@/lib/release/booklet.json";

export const dynamic = "force-dynamic";

const m = booklet as BookletManifest;

/**
 * The booklet's PDF, counted for Release metrics on the way: every
 * "Download" button links here, and this sends the browser on to the file.
 */
export function GET(req: NextRequest) {
  after(() => recordContentEvent(req, { item: "booklet", action: "download" }, req.headers.get("referer")));
  return NextResponse.redirect(new URL(`${m.base}/${m.pdf.name}`, req.url), { status: 302, headers: { "Cache-Control": "no-store", "X-Robots-Tag": "noindex" } });
}
