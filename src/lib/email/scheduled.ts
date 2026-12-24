import "server-only";
import { revalidatePath } from "next/cache";
import { fromZonedInputValue } from "@/lib/time";
import type { ActionResult } from "@/app/portal/actions";
import type { getCurrentUser } from "@/lib/auth";
import { SCHEDULE_MIN_LEAD_MINUTES, SCHEDULE_MAX_DAYS, scheduledWhen } from "./scheduled-shared";

export type ScheduledKind = "group" | "direct" | "reminder" | "certificates";

/** Form fields that belong to the button pressed, not the email itself. */
const NOT_KEPT = new Set(["intent", "sendAt", "scheduleId"]);

/** The form as [name, value] pairs, without the button and schedule fields. */
export function keptFields(form: FormData): [string, string][] {
  const out: [string, string][] = [];
  for (const [k, v] of form.entries()) {
    if (NOT_KEPT.has(k) || k.startsWith("$ACTION") || typeof v !== "string") continue;
    out.push([k, v]);
  }
  return out;
}

/** Rebuilds a form from kept fields, with the given button pressed. */
export function formFrom(fields: [string, string][], intent: string, extra: Record<string, string> = {}) {
  const fd = new FormData();
  for (const [k, v] of fields) if (!NOT_KEPT.has(k)) fd.append(k, v);
  fd.set("intent", intent);
  for (const [k, v] of Object.entries(extra)) fd.set(k, v);
  return fd;
}

/** When to send, from the "sendAt" field (UK time), or a reason it can't be used. */
export function readSendAt(form: FormData, now = new Date()): { ok: true; at: Date } | { ok: false; error: string } {
  const raw = String(form.get("sendAt") ?? "");
  const iso = fromZonedInputValue(raw);
  if (!iso) return { ok: false, error: "Choose the date and time to send it." };
  const at = new Date(iso);
  if (at.getTime() < now.getTime() + SCHEDULE_MIN_LEAD_MINUTES * 60_000)
    return { ok: false, error: `Choose a time at least ${SCHEDULE_MIN_LEAD_MINUTES} minutes from now, or press Send to send it straight away.` };
  if (at.getTime() > now.getTime() + SCHEDULE_MAX_DAYS * 86_400_000) return { ok: false, error: `Choose a time within the next ${SCHEDULE_MAX_DAYS} days.` };
  return { ok: true, at };
}

type Ctx = Pick<NonNullable<Awaited<ReturnType<typeof getCurrentUser>>>, "db" | "user" | "profile">;

/**
 * Saves the form to be sent later, instead of sending it. Called by each
 * send action once the form has passed the same checks as a real send, so
 * a scheduled email is one that would have gone if sent now. With
 * "scheduleId" in the form, it updates that scheduled email instead.
 */
export async function saveScheduled(
  ctx: Ctx,
  form: FormData,
  o: { kind: ScheduledKind; subject: string; audience: string; count: number; sender: string; warning?: string | null },
): Promise<ActionResult> {
  const when = readSendAt(form);
  if (!when.ok) return { ok: false, error: when.error, fieldErrors: { sendAt: when.error } };
  const row = {
    kind: o.kind,
    send_at: when.at.toISOString(),
    fields: keptFields(form),
    subject: o.subject.slice(0, 300),
    audience: o.audience.slice(0, 600),
    recipient_count: o.count,
    send_as: ctx.user.id,
    send_as_name: o.sender || ctx.profile.fullName,
    updated_by: ctx.user.id,
    updated_at: new Date().toISOString(),
  };
  const id = String(form.get("scheduleId") ?? "");
  const table = ctx.db.from("scheduled_emails");
  if (id) {
    if (!/^[0-9a-f-]{36}$/i.test(id)) return { ok: false, error: "That scheduled email couldn't be found." };
    const { data, error } = await table.update(row).eq("id", id).eq("status", "scheduled").select("id");
    if (error) return { ok: false, error: missingTable(error) ?? "Couldn't save the changes. Please try again." };
    if (!data?.length) return { ok: false, error: "It has already started sending or was cancelled, so it can't be changed." };
  } else {
    const { error } = await table.insert({ ...row, created_by: ctx.user.id });
    if (error) return { ok: false, error: missingTable(error) ?? "Couldn't schedule it. Please try again." };
  }
  revalidatePath("/admin/email");
  const who = o.kind === "direct" ? o.audience.replace(/^To /, "") : `${o.count} ${o.count === 1 ? "person" : "people"}`;
  return {
    ok: true,
    message: `${id ? "Updated. It's" : "Scheduled. It's"} going to ${who} on ${scheduledWhen(when.at)} (UK time). You can preview each person's email, change it or cancel it under Scheduled emails.${o.warning ? ` ${o.warning}` : ""}`,
  };
}

function missingTable(e: { message: string; code?: string }) {
  return e.code === "42P01" || e.code === "PGRST205" || (/scheduled_emails/.test(e.message) && /does not exist|schema cache/.test(e.message))
    ? "Scheduling isn't set up yet. Run supabase/migrations/20270103000000_scheduled_emails.sql in Supabase first."
    : null;
}

/** How many went, from the Send button's message ("Sent to 12 of 14 people", "Sent to Sam"). */
export function deliveredFrom(r: { ok: boolean; message?: string }): number | null {
  if (!r.ok) return 0;
  const m = /sent to (\d+) of \d+/i.exec(r.message ?? "");
  if (m) return Number(m[1]);
  return /^sent to /i.test(r.message ?? "") ? 1 : null;
}
