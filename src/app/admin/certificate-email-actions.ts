"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireAccess } from "@/lib/auth";
import { sendBatch, sendEmail } from "@/lib/email/resend";
import { certificateEmail, certificateEmailGroups, certificateEmailLead, certificateGreeting, isProfessional, prizesToReceive, type CertEmailCertificate, type CertEmailLead } from "@/lib/email/certificate-email";
import { createAccountFor, loginDetailsAvailable, prepareLogins, type LoginDetails } from "@/lib/accounts/login-details";
import { getCertEdition, getCertificatesBoard } from "@/lib/certificates/server";
import { renderCertificatePdf } from "@/lib/certificates/pdf";
import { certificateFileName, type CertEdition, type CertificateData } from "@/lib/certificates/kinds";
import { getSwitches } from "@/lib/switches";
import { SITE_URL } from "@/lib/site";
import { saveScheduled } from "@/lib/email/scheduled";
import type { AccountType } from "@/lib/types";
import type { ActionResult } from "@/app/portal/actions";

/** One person who'd get the email. */
export type CertEmailRow = {
  email: string;
  name: string;
  lead: CertEmailLead;
  /** Every group they're in (an oral presenter who won a prize is in both), lead first. */
  groups: CertEmailLead[];
  certificates: string[];
  /** Their certificate goes attached to the email (speakers, workshop leads, judges, and anyone without an account). */
  attached: boolean;
  /** A speaker, workshop lead or judge: login details go with it, if you choose. */
  professional: boolean;
  /** Known only from the website: an account is made for them if login details go. */
  noAccount: boolean;
  /**
   * The prizes they're told they'll hear about separately, for example
   * "Winner, Best Poster". shared: someone else holds the same prize too
   * (a poster presented by two people, say), so check it's meant.
   */
  prizes: { label: string; title: string; shared: string[] }[];
};

type Person = {
  email: string;
  name: string;
  firstName: string | null;
  roles: AccountType[];
  cert: CertEmailCertificate;
  /** Everything printed, to draw the PDF for someone without an account. */
  print: Pick<CertificateData, "parts" | "positions" | "name" | "serial" | "issuedAt">;
  holder: string;
  attached: boolean;
  professional: boolean;
  noAccount: boolean;
};

/** The certificate as a PDF attachment, for someone who can't sign in to download it. */
async function attachmentFor(p: Person, ed: CertEdition) {
  if (!p.attached || !p.print.serial) return undefined;
  return [{ filename: certificateFileName(p.print, ed.year), content: await renderCertificatePdf(p.print, ed) }];
}

function senderLine(profile: { fullName: string | null; accountType: AccountType; committeePosition: string | null }) {
  const role = profile.accountType === "president" ? "President" : profile.accountType === "vice_president" ? "Vice President" : profile.committeePosition;
  return [profile.fullName, role].filter(Boolean).join(", ");
}


/** Someone who'd be expected to get the email but won't, and why. */
export type CertEmailMissing = { name: string; groups: CertEmailLead[]; reason: string; fix: "certificates" | "none" };

/** Everyone with an issued certificate and an email address, one entry each. */
async function audience() {
  const { db, profile } = await requireAccess("send_email", "/admin/email");
  if (!profile.access.owner && !profile.access.can.manage_certificates)
    return { ok: false as const, error: "Sending this needs the Certificates permission too, so you can see who has one." };
  const [board, ed, switches] = await Promise.all([getCertificatesBoard(db), getCertEdition(), getSwitches()]);
  if (!board.ready) return { ok: false as const, error: "Certificates aren't set up yet. Run the certificates migration first." };
  if (board.error) return { ok: false as const, error: "Couldn't load certificates. Please try again." };
  // One certificate each. People without an account are included once the
  // committee has added an email address for them (Certificates, Change…).
  // Someone with an account comes first if both share an address.
  const people = new Map<string, Person>();
  // Anyone left out who was there on the day (checked in, or a role that
  // doesn't need checking in), with the reason, so nobody is missed silently.
  const missing: CertEmailMissing[] = [];
  let notCheckedIn = 0;
  for (const r of [...board.rows].sort((x, y) => Number(!x.userId) - Number(!y.userId))) {
    const groups = certificateEmailGroups(r.parts);
    const there = Boolean(r.checkedInAt) || !r.needsCheckIn;
    if (!r.eligible) {
      if (r.overrideInclude === false) missing.push({ name: r.name, groups, reason: "Held back by hand on the Certificates page, so they have no certificate.", fix: "certificates" });
      else if (there) missing.push({ name: r.name, groups, reason: "Their certificate has no name to print. Add one on the Certificates page.", fix: "certificates" });
      else notCheckedIn++;
      continue;
    }
    if (!r.serial) {
      missing.push({ name: r.name, groups, reason: "Their certificate hasn't been given a number yet. Reload this page in a minute; if it stays, open the Certificates page.", fix: "certificates" });
      continue;
    }
    if (!r.email) {
      missing.push({ name: r.name, groups, reason: r.userId ? "Their account has no email address." : "Known only from the website, with no email address. Add one on the Certificates page (Change…).", fix: r.userId ? "none" : "certificates" });
      continue;
    }
    const email = r.email.toLowerCase();
    const same = people.get(email);
    if (same) {
      // The same person known twice (an account and a website entry) is fine; two people sharing an address isn't.
      const surname = (n: string) => n.trim().toLowerCase().split(/\s+/).pop();
      if (!(same.noAccount !== !r.userId && surname(same.name) === surname(r.name)) && same.name.trim().toLowerCase() !== r.name.trim().toLowerCase())
        missing.push({ name: r.name, groups, reason: `Shares an email address with ${same.name}, who gets the email instead. Give one of them their own address on the Certificates page.`, fix: "certificates" });
      continue;
    }
    people.set(email, {
      email,
      name: r.name,
      firstName: certificateGreeting(r.accountName, r.name),
      roles: r.roles,
      cert: { name: r.name, parts: r.parts, positions: r.positions, serial: r.serial },
      print: { parts: r.parts, positions: r.positions, name: r.name, serial: r.serial, issuedAt: r.issuedAt },
      holder: r.holder,
      attached: !r.userId || isProfessional(r.parts),
      professional: isProfessional(r.parts),
      noAccount: !r.userId,
    });
  }
  // The booklet is announced too once its public page is switched on (the
  // Release page's own switch; a missing one counts as off).
  const bookletOn = (switches as Partial<Record<string, boolean>>).booklet_release === true;
  return { ok: true as const, people: [...people.values()], missing, notCheckedIn, ed, released: switches.certificates, feedbackFirst: switches.post_conference, booklet: bookletOn ? `${SITE_URL}/release` : null, profile };
}

/** Who the email would go to, and what each person's leads with. */
export async function listCertificateRecipients(): Promise<{ ok: true; people: CertEmailRow[]; missing: CertEmailMissing[]; notCheckedIn: number; released: boolean; booklet: boolean; loginAvailable: boolean } | { ok: false; error: string }> {
  const a = await audience();
  if (!a.ok) return a;
  // Who holds each prize, to flag one held by more than one person.
  const holders = new Map<string, string[]>();
  for (const p of a.people)
    for (const z of prizesToReceive(p.cert.parts)) {
      const k = `${z.ref}|${z.award}`;
      holders.set(k, [...(holders.get(k) ?? []), p.name]);
    }
  return {
    ok: true,
    released: a.released,
    booklet: Boolean(a.booklet),
    missing: a.missing,
    notCheckedIn: a.notCheckedIn,
    people: a.people.map((p) => ({
      email: p.email,
      name: p.name,
      lead: certificateEmailLead(p.cert.parts),
      groups: certificateEmailGroups(p.cert.parts),
      certificates: [...new Set(p.cert.parts.map((c) => c.kind))],
      attached: p.attached,
      professional: p.professional,
      noAccount: p.noAccount,
      prizes: prizesToReceive(p.cert.parts).map((z) => ({
        label: `${z.place}, ${z.prize}`,
        title: z.title,
        shared: (holders.get(`${z.ref}|${z.award}`) ?? []).filter((n) => n !== p.name),
      })),
    })),
    loginAvailable: loginDetailsAvailable(),
  };
}

const previewSchema = z.object({
  email: z.string().email().nullable(),
  lead: z.string().optional(),
  /** Without an account: the version with the certificate attached. */
  attached: z.boolean().optional(),
  /** Show professionals' login details (as a sample). */
  login: z.boolean().optional().default(true),
  note: z.string().max(1500).optional().default(""),
});

/** The first person matching a group (and, if asked, with or without an account). */
const sampleOf = (people: Person[], lead?: string, attached?: boolean) =>
  people.find((p) => certificateEmailLead(p.cert.parts) === lead && (attached === undefined || p.attached === attached)) ??
  people.find((p) => certificateEmailLead(p.cert.parts) === lead) ??
  people[0];

/** One person's email exactly as they'd get it, or the first person's whose email leads with `lead`. */
export async function previewCertificateEmail(input: z.input<typeof previewSchema>): Promise<{ ok: true; who: string; subject: string; html: string } | { ok: false; error: string }> {
  const v = previewSchema.safeParse(input);
  if (!v.success) return { ok: false, error: "Couldn't make a preview." };
  const a = await audience();
  if (!a.ok) return a;
  const person = v.data.email
    ? a.people.find((p) => p.email === v.data.email!.toLowerCase())
    : sampleOf(a.people, v.data.lead, v.data.attached);
  if (!person) return { ok: false, error: "Nobody has a certificate yet." };
  const e = certificateEmail({ siteUrl: SITE_URL, firstName: person.firstName, cert: person.cert, ed: a.ed, feedbackFirst: a.feedbackFirst, booklet: a.booklet, note: v.data.note, sender: senderLine(a.profile), attached: person.attached, login: person.professional && v.data.login ? "sample" : null });
  const who = person.professional ? `${person.name} (certificate attached${v.data.login ? ", with login details" : ""})` : person.attached ? `${person.name} (no account: certificate attached)` : person.name;
  return { ok: true, who, subject: e.subject, html: e.html };
}

const sendSchema = z.object({
  note: z.string().trim().max(1500, "Keep the note under 1,500 characters.").optional().default(""),
  intent: z.enum(["test", "send", "schedule"]),
  lead: z.string().optional().default(""),
  /** For a test: the email for someone without an account, with their certificate attached. */
  attached: z.enum(["", "1"]).optional().default(""),
  /** Login details for speakers, workshop leads and judges (an account is made for anyone without one). */
  login: z.boolean(),
});

/**
 * Sends everyone with a certificate their own email, thanking them for their
 * part on the day and pointing them to My Hub. Only once certificates are
 * released, so the link works when they click it. A test goes to you.
 */
export async function sendCertificateEmails(_: ActionResult, form: FormData): Promise<ActionResult> {
  const parsed = sendSchema.safeParse({ note: form.get("note") ?? "", intent: form.get("intent"), lead: form.get("lead") ?? "", attached: form.get("attached") ?? "", login: form.get("login") === "on" });
  if (!parsed.success) return { ok: false, error: "Please check the highlighted fields.", fieldErrors: { note: parsed.error.issues[0]?.message ?? "" } };
  const v = parsed.data;
  const a = await audience();
  if (!a.ok) return { ok: false, error: a.error };
  const { db, user } = await requireAccess("send_email", "/admin/email");
  const sender = senderLine(a.profile);

  if (v.intent === "test") {
    const sample = sampleOf(a.people, v.lead || undefined, v.attached === "1" ? true : undefined);
    if (!sample) return { ok: false, error: "Nobody has a certificate yet, so there's nothing to test." };
    const e = certificateEmail({ siteUrl: SITE_URL, firstName: a.profile.fullName?.split(" ")[0] ?? null, cert: sample.cert, ed: a.ed, feedbackFirst: a.feedbackFirst, booklet: a.booklet, note: v.note, sender, attached: sample.attached, login: sample.professional && v.login ? "sample" : null });
    const ok = await sendEmail({ to: user.email!, subject: `[Test] ${e.subject}`, html: e.html, text: e.text, attachments: await attachmentFor(sample, a.ed) });
    return ok
      ? { ok: true, message: `A test has been sent to ${user.email}, written as ${sample.name}'s email but addressed to you${sample.attached ? ", with their certificate attached" : ""}.` }
      : { ok: false, error: "Email isn't set up yet. Add the Resend settings in Vercel first." };
  }

  if (v.intent === "schedule") return scheduleCertificateEmails(form, v, a, sender);
  if (!a.released) return { ok: false, error: "Release the certificates first (Dashboard, Certificates), so the link in the email works." };
  const excluded = new Set(form.getAll("exclude").map((e) => String(e).toLowerCase()));
  const people = a.people.filter((p) => !excluded.has(p.email));
  if (!people.length) return { ok: false, error: a.people.length ? "Everyone has been unticked." : "Nobody has a certificate yet." };

  // Login details for speakers, workshop leads and judges. Anyone known only
  // from the website gets an account first, which takes over their
  // certificate (same number); everyone else keeps their own password, or
  // gets a fresh temporary one if they never chose one.
  const logins = new Map<string, LoginDetails>();
  const pros = people.filter((p) => p.professional);
  const accountProblems: string[] = [];
  if (v.login && pros.length) {
    if (!loginDetailsAvailable()) return { ok: false, error: "Login details need SUPABASE_SERVICE_ROLE_KEY in Vercel. Add it and redeploy, or untick \"Include login details\"." };
    const existing = await prepareLogins(pros.filter((p) => !p.noAccount).map((p) => ({ email: p.email, joined: true })));
    if (!existing) return { ok: false, error: "Could not prepare login details. Check SUPABASE_SERVICE_ROLE_KEY in Vercel." };
    for (const [email, l] of existing) logins.set(email, l);
    for (const p of pros.filter((x) => x.noAccount)) {
      const made = await createAccountFor({ email: p.email, fullName: p.name, accountType: p.cert.parts.some((c) => c.kind === "judge") && !p.cert.parts.some((c) => c.kind !== "judge") ? "judge" : "speaker" });
      if (!made) {
        accountProblems.push(p.name);
        continue;
      }
      logins.set(p.email, made.login);
      if (made.userId) {
        const { error } = await db.rpc("link_certificate_account", { p_holder: p.holder, p_user: made.userId });
        if (error) {
          console.error("[certificates] link account", error.message);
          accountProblems.push(p.name);
        }
      }
    }
  }

  // Everyone else goes in batches; those with their certificate attached each
  // get their own email, and replies come to you.
  const batched = people.filter((p) => !p.attached);
  const individual = people.filter((p) => p.attached);
  let delivered = await sendBatch(
    batched.map((p) => {
      const e = certificateEmail({ siteUrl: SITE_URL, firstName: p.firstName, cert: p.cert, ed: a.ed, feedbackFirst: a.feedbackFirst, booklet: a.booklet, note: v.note, sender });
      return { to: p.email, subject: e.subject, html: e.html, text: e.text };
    }),
  );
  const missed: string[] = [];
  for (const p of individual) {
    const e = certificateEmail({ siteUrl: SITE_URL, firstName: p.firstName, cert: p.cert, ed: a.ed, feedbackFirst: a.feedbackFirst, booklet: a.booklet, note: v.note, sender, attached: true, login: p.professional ? (logins.get(p.email) ?? null) : null });
    let ok = false;
    try {
      ok = await sendEmail({ to: p.email, replyTo: user.email ?? undefined, subject: e.subject, html: e.html, text: e.text, attachments: await attachmentFor(p, a.ed) });
    } catch (err) {
      console.error("[certificates] attachment", err);
    }
    if (ok) delivered++;
    else missed.push(p.name);
  }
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
  return {
    ok: true,
    message: `Sent to ${delivered} of ${people.length} ${people.length === 1 ? "person" : "people"}${individual.length ? `, ${individual.length - missed.length} of them with their certificate attached` : ""}${logins.size ? ` and ${logins.size} with login details` : ""}.${missed.length ? ` These didn't go: ${missed.join(", ")}. Try again, or download theirs from Certificates and send it by hand.` : ""}${accountProblems.length ? ` Setting up accounts went wrong for: ${accountProblems.join(", ")}. Check them under Certificates.` : ""}`,
  };
}

/** Saves the certificates email to go later. It only goes if certificates have been released by then. */
async function scheduleCertificateEmails(form: FormData, v: z.output<typeof sendSchema>, a: Extract<Awaited<ReturnType<typeof audience>>, { ok: true }>, sender: string) {
  const excluded = new Set(form.getAll("exclude").map((e) => String(e).toLowerCase()));
  const people = a.people.filter((p) => !excluded.has(p.email));
  if (!people.length) return { ok: false, error: a.people.length ? "Everyone has been unticked." : "Nobody has a certificate yet." };
  if (v.login && people.some((p) => p.professional) && !loginDetailsAvailable())
    return { ok: false, error: "Login details need SUPABASE_SERVICE_ROLE_KEY in Vercel. Add it and redeploy, or untick \"Include login details\"." };
  const { db, user, profile } = await requireAccess("send_email", "/admin/email");
  return saveScheduled({ db, user, profile }, form, {
    kind: "certificates",
    subject: `Your INSPIRE ${a.ed.year} certificate is ready`,
    audience: [
      "Everyone with a certificate when it goes",
      excluded.size ? `${a.people.length - people.length} unticked` : null,
      v.login ? "login details for speakers, workshop leads and judges" : null,
    ].filter(Boolean).join(" · "),
    count: people.length,
    sender,
    warning: a.released ? null : "Certificates aren't released yet: release them before then (Dashboard, Certificates), or it won't send.",
  });
}
