"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireAccess } from "@/lib/auth";
import { sendBatch, sendEmail } from "@/lib/email/resend";
import { certificateEmail, certificateEmailLead, type CertEmailCertificate, type CertEmailLead } from "@/lib/email/certificate-email";
import { getCertEdition, getCertificatesBoard } from "@/lib/certificates/server";
import { getSwitches } from "@/lib/switches";
import { SITE_URL } from "@/lib/site";
import type { AccountType } from "@/lib/types";
import type { ActionResult } from "@/app/portal/actions";

/** One person who'd get the email. */
export type CertEmailRow = {
  email: string;
  name: string;
  lead: CertEmailLead;
  certificates: string[];
};

type Person = { email: string; name: string; firstName: string | null; roles: AccountType[]; cert: CertEmailCertificate };

function senderLine(profile: { fullName: string | null; accountType: AccountType; committeePosition: string | null }) {
  const role = profile.accountType === "president" ? "President" : profile.accountType === "vice_president" ? "Vice President" : profile.committeePosition;
  return [profile.fullName, role].filter(Boolean).join(", ");
}

const firstNameOf = (account: string | null, printed: string) => {
  const words = (account || printed).trim().split(/\s+/);
  const titles = /^(dr|prof|professor|mr|mrs|ms|miss|mx|sir|dame)\.?$/i;
  return words.find((w) => !titles.test(w)) ?? null;
};

/** Everyone with an issued certificate and an email address, one entry each. */
async function audience() {
  const { db, profile } = await requireAccess("send_email", "/admin/email");
  if (!profile.access.owner && !profile.access.can.manage_certificates)
    return { ok: false as const, error: "Sending this needs the Certificates permission too, so you can see who has one." };
  const [board, ed, switches] = await Promise.all([getCertificatesBoard(db), getCertEdition(), getSwitches()]);
  if (!board.ready) return { ok: false as const, error: "Certificates aren't set up yet. Run the certificates migration first." };
  if (board.error) return { ok: false as const, error: "Couldn't load certificates. Please try again." };
  // One certificate each. People without an account have no email address,
  // so the committee sends theirs by hand.
  const people = new Map<string, Person>();
  for (const r of board.rows) {
    if (!r.eligible || !r.email) continue;
    const email = r.email.toLowerCase();
    if (people.has(email)) continue;
    people.set(email, { email, name: r.name, firstName: firstNameOf(r.accountName, r.name), roles: r.roles, cert: { parts: r.parts, positions: r.positions, serial: r.serial } });
  }
  return { ok: true as const, people: [...people.values()], ed, released: switches.certificates, feedbackFirst: switches.post_conference, profile };
}

/** Who the email would go to, and what each person's leads with. */
export async function listCertificateRecipients(): Promise<{ ok: true; people: CertEmailRow[]; released: boolean } | { ok: false; error: string }> {
  const a = await audience();
  if (!a.ok) return a;
  return {
    ok: true,
    released: a.released,
    people: a.people.map((p) => ({ email: p.email, name: p.name, lead: certificateEmailLead(p.cert.parts), certificates: [...new Set(p.cert.parts.map((c) => c.kind))] })),
  };
}

const previewSchema = z.object({ email: z.string().email().nullable(), lead: z.string().optional(), note: z.string().max(1500).optional().default("") });

/** One person's email exactly as they'd get it, or the first person's whose email leads with `lead`. */
export async function previewCertificateEmail(input: z.input<typeof previewSchema>): Promise<{ ok: true; who: string; subject: string; html: string } | { ok: false; error: string }> {
  const v = previewSchema.safeParse(input);
  if (!v.success) return { ok: false, error: "Couldn't make a preview." };
  const a = await audience();
  if (!a.ok) return a;
  const person = v.data.email
    ? a.people.find((p) => p.email === v.data.email!.toLowerCase())
    : a.people.find((p) => certificateEmailLead(p.cert.parts) === v.data.lead) ?? a.people[0];
  if (!person) return { ok: false, error: "Nobody has a certificate yet." };
  const e = certificateEmail({ siteUrl: SITE_URL, firstName: person.firstName, cert: person.cert, ed: a.ed, feedbackFirst: a.feedbackFirst, note: v.data.note, sender: senderLine(a.profile) });
  return { ok: true, who: person.name, subject: e.subject, html: e.html };
}

const sendSchema = z.object({
  note: z.string().trim().max(1500, "Keep the note under 1,500 characters.").optional().default(""),
  intent: z.enum(["test", "send"]),
  lead: z.string().optional().default(""),
});

/**
 * Sends everyone with a certificate their own email, thanking them for their
 * part on the day and pointing them to My Hub. Only once certificates are
 * released, so the link works when they click it. A test goes to you.
 */
export async function sendCertificateEmails(_: ActionResult, form: FormData): Promise<ActionResult> {
  const parsed = sendSchema.safeParse({ note: form.get("note") ?? "", intent: form.get("intent"), lead: form.get("lead") ?? "" });
  if (!parsed.success) return { ok: false, error: "Please check the highlighted fields.", fieldErrors: { note: parsed.error.issues[0]?.message ?? "" } };
  const v = parsed.data;
  const a = await audience();
  if (!a.ok) return { ok: false, error: a.error };
  const { db, user } = await requireAccess("send_email", "/admin/email");
  const sender = senderLine(a.profile);

  if (v.intent === "test") {
    const sample = a.people.find((p) => certificateEmailLead(p.cert.parts) === v.lead) ?? a.people[0];
    if (!sample) return { ok: false, error: "Nobody has a certificate yet, so there's nothing to test." };
    const e = certificateEmail({ siteUrl: SITE_URL, firstName: a.profile.fullName?.split(" ")[0] ?? null, cert: sample.cert, ed: a.ed, feedbackFirst: a.feedbackFirst, note: v.note, sender });
    const ok = await sendEmail({ to: user.email!, subject: `[Test] ${e.subject}`, html: e.html, text: e.text });
    return ok
      ? { ok: true, message: `A test has been sent to ${user.email}, written as ${sample.name}'s email but addressed to you.` }
      : { ok: false, error: "Email isn't set up yet. Add the Resend settings in Vercel first." };
  }

  if (!a.released) return { ok: false, error: "Release the certificates first (Dashboard, Certificates), so the link in the email works." };
  const excluded = new Set(form.getAll("exclude").map((e) => String(e).toLowerCase()));
  const people = a.people.filter((p) => !excluded.has(p.email));
  if (!people.length) return { ok: false, error: a.people.length ? "Everyone has been unticked." : "Nobody has a certificate yet." };

  const delivered = await sendBatch(
    people.map((p) => {
      const e = certificateEmail({ siteUrl: SITE_URL, firstName: p.firstName, cert: p.cert, ed: a.ed, feedbackFirst: a.feedbackFirst, note: v.note, sender });
      return { to: p.email, subject: e.subject, html: e.html, text: e.text };
    }),
  );
  await db.from("email_broadcasts").insert({
    sent_by: user.id,
    sender_name: sender,
    subject: `Your INSPIRE ${a.ed.year} certificate is ready`,
    body: `Certificates ready. Each person's email thanked them for their own part on the day and named every part they played.${v.note ? `\n\nNote: ${v.note}` : ""}`,
    purpose: "service",
    audience_types: [...new Set(people.flatMap((p) => p.roles))],
    audience_statuses: ["approved"],
    audience_note: "Everyone with a certificate",
    include_selected: false,
    recipient_count: people.length,
    delivered_count: delivered,
  });
  revalidatePath("/admin/email");
  if (!delivered) return { ok: false, error: "Nothing was sent. Check that email is set up in Vercel." };
  return { ok: true, message: `Sent to ${delivered} of ${people.length} ${people.length === 1 ? "person" : "people"}.` };
}
