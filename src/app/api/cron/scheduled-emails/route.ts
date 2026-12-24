import { NextResponse, type NextRequest } from "next/server";
import { timingSafeEqual } from "node:crypto";
import { sendDueScheduledEmails } from "@/lib/email/scheduled-run";

export const dynamic = "force-dynamic";
// A due email is sent in full once started, which can take a while for a large group.
export const maxDuration = 300;

function authorised(req: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret) return false;
  const given = Buffer.from(req.headers.get("authorization") ?? "");
  const want = Buffer.from(`Bearer ${secret}`);
  return given.length === want.length && timingSafeEqual(given, want);
}

/**
 * Sends scheduled emails that are due (Dashboard, Email). Called every five
 * minutes (see .github/workflows/scheduled-emails.yml), and by the website
 * itself when someone is using it and an email is due, with
 * `Authorization: Bearer <CRON_SECRET>`.
 */
export async function GET(req: NextRequest) {
  if (!authorised(req)) return NextResponse.json({ error: "unauthorised" }, { status: 401 });
  const result = await sendDueScheduledEmails();
  return NextResponse.json(result, { status: result.ok ? 200 : 500, headers: { "Cache-Control": "no-store" } });
}
