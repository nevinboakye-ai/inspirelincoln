"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireAccess } from "@/lib/auth";
import { serviceClient } from "@/lib/view-as";
import { finish, pressButton, type ScheduledRow } from "@/lib/email/scheduled-run";
import { scheduledGroupRecipients, previewScheduledGroupEmail, type ScheduledRecipient } from "@/app/admin/committee-actions";
import { listReminderRecipients, previewReminder } from "@/app/admin/reminder-actions";
import { listCertificateRecipients, previewCertificateEmail } from "@/app/admin/certificate-email-actions";
import type { ReminderKind } from "@/lib/email/reminders";
import type { ActionResult } from "@/app/portal/actions";

const id = z.string().uuid();

async function load(scheduleId: string) {
  const current = await requireAccess("send_email", "/admin/email");
  if (!id.safeParse(scheduleId).success) return { current, row: null };
  const { data } = await current.db.from("scheduled_emails").select("*").eq("id", scheduleId).maybeSingle();
  return { current, row: (data as ScheduledRow | null) ?? null };
}

const field = (row: ScheduledRow, name: string) => row.fields.find(([k]) => k === name)?.[1] ?? "";
const excludedOf = (row: ScheduledRow) => new Set(row.fields.filter(([k]) => k === "exclude").map(([, v]) => v.toLowerCase()));

/** Cancel a scheduled email that hasn't started sending. */
export async function cancelScheduledEmail(scheduleId: string): Promise<ActionResult> {
  const { current } = await load(scheduleId);
  const { data, error } = await current.db.rpc("cancel_scheduled_email", { p_id: scheduleId });
  if (error) return { ok: false, error: "Couldn't cancel it. Please try again." };
  revalidatePath("/admin/email");
  return data ? { ok: true, message: "Cancelled. Nobody will get it." } : { ok: false, error: "It has already started sending, so it can't be cancelled." };
}

/**
 * Sends a scheduled email straight away, as you. It's taken off the
 * schedule in the same step, so it can't also go at its time.
 */
export async function sendScheduledNow(scheduleId: string): Promise<ActionResult> {
  const { row } = await load(scheduleId);
  if (!row) return { ok: false, error: "That scheduled email couldn't be found." };
  if (row.status !== "scheduled") return { ok: false, error: "It has already been sent or cancelled." };
  const admin = serviceClient();
  if (!admin) return { ok: false, error: "This needs SUPABASE_SERVICE_ROLE_KEY in Vercel." };
  const { data, error } = await admin.rpc("claim_scheduled_email", { p_id: scheduleId });
  if (error) return { ok: false, error: "Couldn't start sending it. Please try again." };
  if (!(data as unknown[] | null)?.length) return { ok: false, error: "It has already started sending or was cancelled." };
  const r = await pressButton(row.kind, row.fields, "send");
  await finish(row.id, r);
  revalidatePath("/admin/email");
  return r;
}

/** Sends you a test of a scheduled email, as the form's "Send me a test" would. */
export async function testScheduledEmail(scheduleId: string): Promise<ActionResult> {
  const { row } = await load(scheduleId);
  if (!row) return { ok: false, error: "That scheduled email couldn't be found." };
  return pressButton(row.kind, row.fields, "test");
}

const editSchema = z.object({
  sendAt: z.string(),
  subject: z.string().optional(),
  body: z.string().optional(),
  note: z.string().optional(),
  date: z.string().optional(),
  time: z.string().optional(),
});

/**
 * Changes when a scheduled email goes, and its wording. It goes through the
 * same checks as scheduling it in the first place, and is then sent as you.
 */
export async function updateScheduledEmail(scheduleId: string, input: z.input<typeof editSchema>): Promise<ActionResult> {
  const { row } = await load(scheduleId);
  if (!row) return { ok: false, error: "That scheduled email couldn't be found." };
  if (row.status !== "scheduled") return { ok: false, error: "It has already started sending or was cancelled, so it can't be changed." };
  const v = editSchema.safeParse(input);
  if (!v.success) return { ok: false, error: "Please check the changes." };
  const changes: Record<string, string | undefined> = { subject: v.data.subject, body: v.data.body, note: v.data.note, date: v.data.date, time: v.data.time };
  const fields: [string, string][] = row.fields.map(([k, val]) => [k, k in changes && changes[k] !== undefined ? changes[k]! : val]);
  // A field that was empty when scheduled (such as a note) may not have been kept.
  for (const [k, val] of Object.entries(changes)) if (val !== undefined && !fields.some(([f]) => f === k) && (k === "note" || k === "time")) fields.push([k, val]);
  return pressButton(row.kind, fields, "schedule", { scheduleId, sendAt: v.data.sendAt });
}

/** Everyone a scheduled email would reach if it went now, each with their own preview. */
export async function listScheduledRecipients(scheduleId: string): Promise<{ ok: true; people: ScheduledRecipient[] } | { ok: false; error: string }> {
  const { row } = await load(scheduleId);
  if (!row) return { ok: false, error: "That scheduled email couldn't be found." };
  const excluded = excludedOf(row);
  if (row.kind === "group" || row.kind === "direct") return scheduledGroupRecipients(row.kind, row.fields);
  if (row.kind === "reminder") {
    const r = await listReminderRecipients(field(row, "kind") as ReminderKind);
    if (!r.ok) return r;
    return {
      ok: true,
      people: r.people.filter((p) => !excluded.has(p.email)).map((p) => ({ email: p.email, name: p.name, detail: [p.detail, `${p.tasks.length} ${p.tasks.length === 1 ? "task" : "tasks"}: ${p.tasks.map((t) => t.title).join(", ")}`].filter(Boolean).join(" · ") })),
    };
  }
  const r = await listCertificateRecipients();
  if (!r.ok) return r;
  return {
    ok: true,
    people: r.people.filter((p) => !excluded.has(p.email)).map((p) => ({ email: p.email, name: p.name, detail: [p.lead, p.attached ? "certificate attached" : null, p.noAccount ? "no account" : null].filter(Boolean).join(" · ") })),
  };
}

/** One person's email from a scheduled send, exactly as they'd get it if it went now. */
export async function previewScheduledEmail(scheduleId: string, email: string): Promise<{ ok: true; subject: string; html: string } | { ok: false; error: string }> {
  const { row } = await load(scheduleId);
  if (!row) return { ok: false, error: "That scheduled email couldn't be found." };
  if (row.kind === "group" || row.kind === "direct") return previewScheduledGroupEmail(row.kind, row.fields, email);
  if (row.kind === "reminder")
    return previewReminder({ kind: field(row, "kind") as ReminderKind, email, date: field(row, "date"), time: field(row, "time"), note: field(row, "note") });
  const r = await previewCertificateEmail({ email, note: field(row, "note"), login: field(row, "login") === "on" });
  return r.ok ? { ok: true, subject: r.subject, html: r.html } : r;
}
