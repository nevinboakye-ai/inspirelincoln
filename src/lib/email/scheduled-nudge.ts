import "server-only";
import { serviceClient } from "@/lib/view-as";

let lastNudge = 0;

/**
 * Checks for due emails from ordinary page traffic, so they go on time even
 * when the scheduled job runs late. Each server checks at most once a
 * minute, and only calls the sender when something is due.
 */
export async function nudgeScheduledEmails(origin: string) {
  const now = Date.now();
  const secret = process.env.CRON_SECRET;
  if (!secret || now - lastNudge < 60_000) return;
  lastNudge = now;
  try {
    const admin = serviceClient();
    if (!admin) return;
    const { data } = await admin.from("scheduled_emails").select("id").eq("status", "scheduled").lte("send_at", new Date().toISOString()).limit(1);
    if (!data?.length) return;
    await fetch(`${origin}/api/cron/scheduled-emails`, { headers: { Authorization: `Bearer ${secret}` }, cache: "no-store", signal: AbortSignal.timeout(280_000) });
  } catch (e) {
    console.error("[scheduled emails] check failed", e);
  }
}
