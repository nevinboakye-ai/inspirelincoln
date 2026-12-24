import { NextResponse, after, type NextRequest } from "next/server";
import { parseContentEvent, recordContentEvent } from "@/lib/metrics/content-events";

export const dynamic = "force-dynamic";

/**
 * Counts one thing done with the booklet or a certificate (opened, a page
 * reached, a number copied, a check on /verify) for Committee dashboard >
 * Release metrics. Downloads are counted where the file is served.
 */
export async function POST(req: NextRequest) {
  const done = new NextResponse(null, { status: 204 });
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return done;
  }
  const e = parseContentEvent(body);
  if (e) after(() => recordContentEvent(req, e, (body as { referrer?: unknown }).referrer));
  return done;
}
