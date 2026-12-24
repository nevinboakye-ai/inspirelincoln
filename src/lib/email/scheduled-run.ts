import "server-only";
import { createClient as createPlainClient } from "@supabase/supabase-js";
import { actingAs } from "@/lib/acting-as";
import { loadCurrent, type SessionUser } from "@/lib/auth";
import { emailConfigured } from "@/lib/email/resend";
import { SUPABASE_ANON_KEY, SUPABASE_URL } from "@/lib/supabase/env";
import { serviceClient } from "@/lib/view-as";
import { sendBroadcast, sendDirectEmail } from "@/app/admin/committee-actions";
import { sendReminders } from "@/app/admin/reminder-actions";
import { sendCertificateEmails } from "@/app/admin/certificate-email-actions";
import type { ActionResult } from "@/app/portal/actions";
import { deliveredFrom, formFrom, type ScheduledKind } from "./scheduled";
import type { ScheduledStatus } from "./scheduled-shared";

/** The Send button behind each kind of scheduled email. */
const ACTIONS: Record<ScheduledKind, (prev: ActionResult, form: FormData) => Promise<ActionResult>> = {
  group: sendBroadcast,
  direct: sendDirectEmail,
  reminder: sendReminders,
  certificates: sendCertificateEmails,
};

export type ScheduledRow = {
  id: string;
  kind: ScheduledKind;
  send_at: string;
  status: ScheduledStatus;
  fields: [string, string][];
  subject: string;
  audience: string;
  recipient_count: number | null;
  send_as: string | null;
  send_as_name: string | null;
  created_by: string | null;
  created_at: string;
  updated_by: string | null;
  updated_at: string;
  started_at: string | null;
  finished_at: string | null;
  result: string | null;
  delivered: number | null;
  cancelled_by: string | null;
  cancelled_at: string | null;
};

const isRedirect = (e: unknown) => typeof (e as { digest?: unknown })?.digest === "string" && (e as { digest: string }).digest.startsWith("NEXT_REDIRECT");

/**
 * Presses the form's button (send, test or schedule) for a scheduled email,
 * as whoever is current: the signed-in person, or inside actingAs the person
 * who scheduled it.
 */
export async function pressButton(kind: ScheduledKind, fields: [string, string][], intent: "send" | "test" | "schedule", extra: Record<string, string> = {}): Promise<NonNullable<ActionResult>> {
  try {
    const r = await ACTIONS[kind](null, formFrom(fields, intent, extra));
    return r ?? { ok: false, error: "Nothing happened. Please try again." };
  } catch (e) {
    // requireAccess redirects anyone without the permission.
    if (isRedirect(e)) return { ok: false, error: "They no longer have permission to send email, so it wasn't sent." };
    console.error("[scheduled emails] send failed", e);
    return { ok: false, error: `Something went wrong while sending (${e instanceof Error ? e.message : "unknown error"}). Some people may already have it: check Sent before sending it again.` };
  }
}

/**
 * Opens a short session for the person who scheduled the email, so it goes
 * exactly as if they had pressed Send: with their permissions, their name
 * in the sign-off and replies to their address. The same way "View as"
 * works, their own last sign-in time is put back afterwards, and the
 * session is ended as soon as the email has gone.
 */
async function sessionFor(userId: string): Promise<{ ok: true; db: unknown; current: NonNullable<Awaited<ReturnType<typeof loadCurrent>>>; end: () => Promise<void> } | { ok: false; error: string }> {
  const admin = serviceClient();
  if (!admin) return { ok: false, error: "Scheduled emails need SUPABASE_SERVICE_ROLE_KEY in Vercel." };
  const { data: found } = await admin.auth.admin.getUserById(userId);
  const account = found?.user;
  if (!account?.email) return { ok: false, error: "The person who scheduled it no longer has an account, so it wasn't sent." };
  const ownSignIn = account.last_sign_in_at ?? null;
  const { data: link, error: linkError } = await admin.auth.admin.generateLink({ type: "magiclink", email: account.email });
  const hashed = link?.properties?.hashed_token;
  if (linkError || !hashed) return { ok: false, error: "Couldn't send it as the person who scheduled it. It will need sending by hand." };
  const auth = createPlainClient(SUPABASE_URL, SUPABASE_ANON_KEY, { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } });
  const { data: verified, error } = await auth.auth.verifyOtp({ type: "magiclink", token_hash: hashed });
  const session = verified?.session;
  const { error: keepError } = await admin.rpc("keep_last_sign_in", { p_user: userId, p_at: ownSignIn });
  if (keepError) console.error("[scheduled emails] could not keep last sign-in", keepError.message);
  if (error || !session || session.user.id !== userId) return { ok: false, error: "Couldn't send it as the person who scheduled it. It will need sending by hand." };
  const end = async () => {
    try {
      await auth.auth.signOut({ scope: "local" });
    } catch {}
  };
  const db = createPlainClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: { headers: { Authorization: `Bearer ${session.access_token}` } },
  });
  const user: SessionUser = { id: session.user.id, email: session.user.email, app_metadata: session.user.app_metadata, user_metadata: session.user.user_metadata };
  const current = await loadCurrent(db as never, user);
  if (!current) {
    await end();
    return { ok: false, error: "The person who scheduled it no longer has an account, so it wasn't sent." };
  }
  return { ok: true, db, current, end };
}

/** Sends one claimed email as the person who scheduled it, and records how it went. */
async function sendClaimed(row: ScheduledRow): Promise<NonNullable<ActionResult>> {
  let r: NonNullable<ActionResult>;
  if (!row.send_as) r = { ok: false, error: "The person who scheduled it no longer has an account, so it wasn't sent." };
  else {
    const s = await sessionFor(row.send_as);
    if (!s.ok) r = { ok: false, error: s.error };
    else {
      try {
        r = await actingAs.run({ db: s.db, current: s.current }, () => pressButton(row.kind, row.fields, "send"));
      } finally {
        await s.end();
      }
    }
  }
  await finish(row.id, r);
  return r;
}

export async function finish(id: string, r: NonNullable<ActionResult>) {
  const { error } = (await serviceClient()?.rpc("finish_scheduled_email", { p_id: id, p_ok: r.ok, p_result: (r.ok ? r.message : r.error) ?? "", p_delivered: deliveredFrom(r) })) ?? { error: null };
  if (error) console.error("[scheduled emails] couldn't record the result", error.message);
}

/**
 * Sends every scheduled email that's due, one at a time, oldest first. Each
 * is picked up once only, so two runs at the same moment can't both send it.
 * Stops starting new ones after `budgetMs`, leaving the rest for next time.
 */
export async function sendDueScheduledEmails({ budgetMs = 90_000 } = {}): Promise<{ ok: boolean; sent: number; failed: number; error?: string }> {
  const admin = serviceClient();
  if (!admin) return { ok: false, sent: 0, failed: 0, error: "SUPABASE_SERVICE_ROLE_KEY is not set" };
  // Without email set up, leave them waiting rather than failing them.
  if (!emailConfigured()) return { ok: false, sent: 0, failed: 0, error: "Resend is not set up" };
  const started = Date.now();
  let sent = 0;
  let failed = 0;
  while (Date.now() - started < budgetMs) {
    const { data, error } = await admin.rpc("claim_scheduled_email", {});
    if (error) return { ok: false, sent, failed, error: error.message };
    const row = ((data ?? []) as ScheduledRow[])[0];
    if (!row) break;
    const r = await sendClaimed(row);
    if (r.ok) sent++;
    else failed++;
    console.info(`[scheduled emails] ${row.kind} "${row.subject}": ${r.ok ? r.message : r.error}`);
  }
  return { ok: true, sent, failed };
}
