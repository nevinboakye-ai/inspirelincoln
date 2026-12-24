"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireAccess } from "@/lib/auth";
import { ACCOUNT_STATUS_LABEL, ACCOUNT_TYPE_LABEL, ACCOUNT_TYPES, canApprove, rolesOf, splitRoles } from "@/lib/accounts";
import { sendBatch, sendEmail } from "@/lib/email/resend";
import { accountDecisionEmail, feedbackEmail, oralSlotEmail } from "@/lib/email/messages";
import { escapeHtml, renderEmail } from "@/lib/email/template";
import { SITE_URL } from "@/lib/site";
import { EMAIL_PRESETS, NOT_ACCEPTED_GROUPS, NOT_ACCEPTED_LABEL, fillPlaceholders, type NotAcceptedGroup } from "@/lib/email/presets";
import { loginDetailsAvailable, prepareLogins, type LoginDetails } from "@/lib/accounts/login-details";
import { serviceClient } from "@/lib/view-as";
import { saveScheduled } from "@/lib/email/scheduled";
import type { AccountStatus, AccountType, SubmissionKind } from "@/lib/types";
import type { ActionResult } from "@/app/portal/actions";

const reviewSchema = z.object({
  id: z.string().uuid(),
  status: z.enum(["approved", "waitlisted", "declined", "pending"]),
  type: z.enum(ACCOUNT_TYPES as [AccountType, ...AccountType[]]),
  note: z.string().trim().max(1000).optional().default(""),
  notify: z.boolean(),
});

/** Executive review of an account. Updates the account and the registration together, then emails the person. */
export async function reviewAccount(_: ActionResult, form: FormData): Promise<ActionResult> {
  const { db, user, profile } = await requireAccess("review_accounts", "/admin/accounts");
  const parsed = reviewSchema.safeParse({ ...Object.fromEntries(form), notify: form.get("notify") === "on" });
  if (!parsed.success) return { ok: false, error: "Choose a decision." };
  const v = parsed.data;
  if (v.id === user.id && !profile.access.leadership) return { ok: false, error: "You can't review your own account." };
  if (v.status === "approved" && !canApprove(profile.access, v.type))
    return { ok: false, error: "Only the president or vice president can approve executive committee accounts." };

  const { data, error } = await db.rpc("review_account", { target: v.id, new_status: v.status, new_type: v.type, note: v.note || null });
  if (error) {
    const msg = error.message.includes("site owner")
      ? "Only the site owner can change the site owner's account."
      : error.message.includes("president")
        ? "Only the president or vice president can approve executive committee accounts."
        : "Could not save the decision.";
    return { ok: false, error: msg };
  }
  const p = Array.isArray(data) ? data[0] : data;
  let emailed = false;
  if (v.notify && p?.email) {
    const mail = accountDecisionEmail({ siteUrl: SITE_URL, name: p.full_name, status: v.status as AccountStatus, type: v.type, note: v.note || null });
    if (mail) emailed = await sendEmail({ to: p.email, ...mail });
  }
  revalidatePath("/admin/accounts");
  revalidatePath("/admin");
  const label = { approved: "Approved", waitlisted: "Added to the waitlist", declined: "Declined", pending: "Moved back to review" }[v.status];
  return { ok: true, message: `${label}.${v.notify ? (emailed ? " They've been emailed." : " Email isn't set up yet, so they weren't emailed.") : ""}` };
}

const feedbackSchema = z.object({
  submissionId: z.string().uuid(),
  decision: z.enum(["comment", "changes_requested", "approved"]),
  body: z.string().trim().max(5000),
});

/** Committee feedback on a slide deck or poster. A decision also updates the submission's status. */
export async function giveFeedback(_: ActionResult, form: FormData): Promise<ActionResult> {
  const { db } = await requireAccess("review_submissions", "/admin/submissions");
  const parsed = feedbackSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { ok: false, error: "Choose a decision." };
  const v = parsed.data;
  if (v.decision !== "approved" && v.body.length < 3) return { ok: false, fieldErrors: { body: "Write some feedback for the presenter." } };

  const { data: sub } = await db.from("presentation_submissions").select("id, kind, title, user_id").eq("id", v.submissionId).maybeSingle();
  if (!sub) return { ok: false, error: "Submission not found." };
  const { error } = await db.from("submission_feedback").insert({ submission_id: v.submissionId, decision: v.decision, body: v.body });
  if (error) return { ok: false, error: "Could not save your feedback." };

  const { data: rows } = await db.rpc("submission_presenter", { sub: v.submissionId });
  const person = Array.isArray(rows) ? rows[0] : rows;
  let emailed = false;
  if (person?.email) {
    emailed = await sendEmail({
      to: person.email,
      ...feedbackEmail({ siteUrl: SITE_URL, name: person.full_name, kind: sub.kind as SubmissionKind, title: sub.title, decision: v.decision }),
    });
  }
  revalidatePath(`/admin/submissions/${v.submissionId}`);
  revalidatePath("/admin/submissions");
  return { ok: true, message: emailed ? "Feedback saved and the presenter has been emailed." : "Feedback saved. The presenter will see it in their account." };
}

const broadcastSchema = z.object({
  subject: z.string().trim().min(3, "Write a subject.").max(160),
  body: z.string().trim().min(10, "Write your message.").max(10000),
  purpose: z.enum(["service", "marketing"]),
  types: z.array(z.enum(ACCOUNT_TYPES as [AccountType, ...AccountType[]])),
  notAccepted: z.array(z.enum(NOT_ACCEPTED_GROUPS as [NotAcceptedGroup, ...NotAcceptedGroup[]])),
  statuses: z.array(z.enum(["pending", "approved", "waitlisted", "declined"])),
  includeSelected: z.boolean(),
  includeLogin: z.boolean(),
  intent: z.enum(["preview", "test", "send", "schedule"]),
});

export type BroadcastResult = (ActionResult & { count?: number }) | null;

type Recipient = { email: string; full_name: string | null; joined: boolean };

/** Someone a group email will go to, as shown in the recipient list. */
export type RecipientRow = Recipient & {
  account_type: AccountType;
  account_status: AccountStatus | null;
  institution: string | null;
  id: string | null;
  /** On the "Presentation not accepted" list, and whether they still have a delegate place. */
  not_accepted?: NotAcceptedGroup | null;
  /** The abstract they submitted, for {title}, when they're on the "Presentation not accepted" list. */
  abstract_title?: string | null;
  /** Neither an account nor a selected-list entry: only the email from their abstract submission. */
  no_account?: boolean;
};

type Selection = { types: AccountType[]; notAccepted?: NotAcceptedGroup[]; statuses: AccountStatus[]; purpose: "service" | "marketing"; includeSelected: boolean };

type NotAcceptedRow = {
  email: string;
  full_name: string | null;
  account_type: AccountType | null;
  account_status: AccountStatus | null;
  institution: string | null;
  id: string | null;
  joined: boolean;
  attending: boolean;
  abstract_title: string | null;
};

/** Everyone a group email would reach, with duplicates removed and accounts taking priority over the selected list. */
async function resolveRecipients(db: Awaited<ReturnType<typeof requireAccess>>["db"], v: Selection): Promise<{ ok: true; people: RecipientRow[] } | { ok: false }> {
  // Selected people haven't agreed to news, so they only get conference updates.
  const withSelected = v.includeSelected && v.purpose === "service";
  const [accounts, selected] = await Promise.all([
    v.statuses.length && v.types.length
      ? db.rpc("broadcast_recipients", { types: v.types, statuses: v.statuses, marketing_only: v.purpose === "marketing" })
      : Promise.resolve({ data: [], error: null }),
    withSelected && v.types.length ? db.rpc("selected_recipients", { types: v.types }) : Promise.resolve({ data: [], error: null }),
  ]);
  if (accounts.error || selected.error) return { ok: false };
  const seen = new Set<string>();
  const people: RecipientRow[] = [];
  // People whose presentation wasn't accepted come first, so their row (with their abstract) wins over a duplicate from another group.
  const groups = v.notAccepted ?? [];
  if (groups.length) {
    const { data, error } = await db.rpc("not_accepted_recipients");
    if (error) return { ok: false };
    for (const r of (data ?? []) as NotAcceptedRow[]) {
      const group: NotAcceptedGroup = r.attending ? "attending" : "not_attending";
      const e = r.email?.toLowerCase();
      if (!groups.includes(group) || !e || seen.has(e)) continue;
      seen.add(e);
      people.push({
        email: e,
        full_name: r.full_name,
        joined: r.joined,
        account_type: r.account_type ?? "delegate",
        account_status: r.account_status,
        institution: r.institution,
        id: r.id,
        not_accepted: group,
        abstract_title: r.abstract_title,
        no_account: !r.joined && !r.attending,
      });
    }
  }
  for (const [rows, joined] of [[accounts.data, true], [selected.data, false]] as const)
    for (const r of (rows ?? []) as { email: string; full_name: string | null; account_type: AccountType; account_status?: AccountStatus; institution: string | null; id?: string }[]) {
      const e = r.email?.toLowerCase();
      if (!e || seen.has(e)) continue;
      seen.add(e);
      people.push({ email: e, full_name: r.full_name, joined, account_type: r.account_type, account_status: r.account_status ?? null, institution: r.institution, id: r.id ?? null });
    }
  people.sort((a, b) => (a.full_name || a.email).localeCompare(b.full_name || b.email, "en-GB"));
  return { ok: true, people };
}

const selectionSchema = z.object({
  types: z.array(z.enum(ACCOUNT_TYPES as [AccountType, ...AccountType[]])),
  notAccepted: z.array(z.enum(NOT_ACCEPTED_GROUPS as [NotAcceptedGroup, ...NotAcceptedGroup[]])).default([]),
  statuses: z.array(z.enum(["pending", "approved", "waitlisted", "declined"])),
  purpose: z.enum(["service", "marketing"]),
  includeSelected: z.boolean(),
});

/** The live list of who a group email will reach, shown while the committee chooses groups. */
export async function previewRecipients(input: Selection): Promise<{ ok: true; people: RecipientRow[] } | { ok: false; error: string }> {
  const { db } = await requireAccess("send_email", "/admin/email");
  const parsed = selectionSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Choose who to send to." };
  const r = await resolveRecipients(db, parsed.data);
  return r.ok ? r : { ok: false, error: "Could not load the recipients." };
}

function senderLine(profile: { fullName: string | null; accountStatus: string; accountType: AccountType; committeePosition: string | null }) {
  return [profile.fullName, profile.accountStatus === "approved" ? (profile.accountType === "president" ? "President" : profile.accountType === "vice_president" ? "Vice president" : profile.committeePosition) : null]
    .filter(Boolean)
    .join(", ");
}

const WEBSITE = SITE_URL.replace(/^https?:\/\//, "");

/** Their presentation titles, from their account or the selected list, for the {title} placeholder. */
async function titlesFor(db: Awaited<ReturnType<typeof requireAccess>>["db"], emails: string[]) {
  const reader = serviceClient() ?? db;
  const titles = new Map<string, string>();
  for (let i = 0; i < emails.length; i += 200) {
    const chunk = emails.slice(i, i + 200);
    const [{ data: roster }, { data: accounts }] = await Promise.all([
      reader.from("delegate_roster").select("email, presentation_title").in("email", chunk),
      reader.from("profiles").select("email, presentation_title").in("email", chunk),
    ]);
    for (const r of [...(roster ?? []), ...(accounts ?? [])]) if (r.presentation_title) titles.set(String(r.email).toLowerCase(), r.presentation_title);
  }
  return titles;
}

/**
 * The email itself. Placeholders such as {first_name} are filled in for each
 * person. If the message starts with its own greeting or ends with its own
 * sign-off, ours are left out. With login details, a box shows the website,
 * their email and, where needed, a temporary password.
 */
function buildEmail(o: {
  subject: string;
  body: string;
  purpose: "service" | "marketing" | "direct";
  sender: string;
  name: string | null;
  joined: boolean;
  title?: string | null;
  login?: LoginDetails | "sample" | null;
  /** Not on the site or the selected list, so no "Set up your account" button. */
  noAccount?: boolean;
}) {
  const filled = fillPlaceholders(o.body, { first_name: o.name?.split(" ")[0], full_name: o.name, title: o.title, website: WEBSITE });
  const subject = fillPlaceholders(o.subject, { first_name: o.name?.split(" ")[0], full_name: o.name, title: o.title, website: WEBSITE });
  const ownGreeting = /^\s*(dear|hello|hi)\b/i.test(filled);
  const ownSignOff = /(regards|best wishes|sincerely|kind wishes)/i.test(filled.slice(-400));
  const paragraphs = filled.split(/\n{2,}/).map((para) => escapeHtml(para).replace(/\n/g, "<br>"));
  const login = o.login;
  const details =
    login === "sample"
      ? [
          { label: "Website", value: `${WEBSITE}/login` },
          { label: "Email", value: "their email address" },
          { label: "Temporary password", value: "made for each person when you send" },
        ]
      : login
        ? [
            { label: "Website", value: `${WEBSITE}/login` },
            { label: "Email", value: login.email },
            ...(login.kind === "temporary"
              ? [{ label: "Temporary password", value: login.password }]
              : [{ label: "Password", value: "the one you chose. Forgotten it? Use \"Forgotten your password?\" on the login page." }]),
          ]
        : undefined;
  const rendered = renderEmail({
    siteUrl: SITE_URL,
    preheader: filled.replace(/^\s*(dear|hello|hi)[^\n]*\n+/i, "").slice(0, 120),
    eyebrow: o.purpose === "marketing" ? "News from INSPIRE" : o.purpose === "direct" ? "A message from INSPIRE" : "Conference update",
    heading: subject,
    paragraphs: [
      ...(ownGreeting ? [] : [`Hello ${escapeHtml(o.name?.split(" ")[0] || "there")},`]),
      ...paragraphs,
      ...(ownSignOff ? [] : [o.sender ? `${escapeHtml(o.sender)}<br>On behalf of the INSPIRE committee` : "The INSPIRE committee"]),
    ],
    details,
    cta: login ? { label: "Log in to My Hub", url: `${SITE_URL}/login` } : o.joined || o.noAccount ? undefined : { label: "Set up your account", url: `${SITE_URL}/auth/activate` },
    footnote: login && login !== "sample" && login.kind === "temporary"
      ? "Keep this email private. The temporary password only works until you choose your own, which you'll be asked to do when you first log in."
      : o.noAccount
        ? "You're receiving this because you submitted an abstract to INSPIRE 2026."
      : !o.joined && !login
        ? "You're receiving this because you were selected to attend INSPIRE. Set up your account with this email address to see your Delegate Card."
        : o.purpose === "marketing"
          ? `You're receiving this because you asked for news about INSPIRE events. <a href="${SITE_URL}/portal/profile" style="color:#1a3154;">Stop these emails</a>.`
          : "You're receiving this because you applied to INSPIRE and it's about the conference.",
  });
  return { subject, ...rendered };
}

/** Who a group email goes to, in words, for the list of scheduled emails. */
function groupAudience(v: { purpose: "service" | "marketing"; types: AccountType[]; notAccepted: NotAcceptedGroup[]; statuses: AccountStatus[]; includeLogin: boolean }, withSelected: boolean, unticked: number) {
  const groups = [...v.types.map((t) => ACCOUNT_TYPE_LABEL[t]), ...v.notAccepted.map((g) => NOT_ACCEPTED_LABEL[g].label)];
  return [
    `${v.purpose === "marketing" ? "News" : "Conference update"} to ${groups.join(", ")}`,
    v.statuses.length ? `${v.statuses.map((x) => ACCOUNT_STATUS_LABEL[x].label.toLowerCase()).join(" or ")} accounts` : null,
    withSelected ? "and people not yet signed up" : null,
    unticked ? `${unticked} unticked` : null,
    v.includeLogin && v.purpose === "service" ? "with login details" : null,
  ].filter(Boolean).join(" · ");
}

const parseBroadcast = (form: FormData) =>
  broadcastSchema.safeParse({
    subject: form.get("subject"),
    body: form.get("body"),
    purpose: form.get("purpose"),
    types: form.getAll("types"),
    notAccepted: form.getAll("notAccepted"),
    statuses: form.getAll("statuses"),
    includeSelected: form.get("includeSelected") === "on",
    includeLogin: form.get("includeLogin") === "on",
    intent: form.get("intent"),
  });

/** One person a scheduled email would go to, for its preview list. */
export type ScheduledRecipient = { email: string; name: string; detail: string };
type PreviewResult = { ok: true; subject: string; html: string } | { ok: false; error: string };

/**
 * Who a scheduled group email or email to one person would go to if it went
 * now, worked out exactly as sending does (so unticked people are left out).
 */
export async function scheduledGroupRecipients(kind: "group" | "direct", fields: [string, string][]): Promise<{ ok: true; people: ScheduledRecipient[] } | { ok: false; error: string }> {
  const { db } = await requireAccess("send_email", "/admin/email");
  const form = formFromFields(fields);
  if (kind === "direct") {
    const to = String(form.get("to") ?? "").toLowerCase();
    const { data } = await db.rpc("email_directory");
    const person = ((data ?? []) as { email: string; full_name: string | null; detail: string; joined: boolean }[]).find((p) => p.email === to);
    if (!person) return { ok: false, error: "They're no longer on the list of people you can email, so it won't send." };
    return { ok: true, people: [{ email: person.email, name: person.full_name || person.email, detail: [person.detail, person.joined ? null : "not signed up yet"].filter(Boolean).join(" · ") }] };
  }
  const parsed = parseBroadcast(formFromFields(fields, "send"));
  if (!parsed.success) return { ok: false, error: "This email has a problem. Edit it to see what." };
  const v = parsed.data;
  const found = await resolveRecipients(db, v);
  if (!found.ok) return { ok: false, error: "Could not load the recipients." };
  const excluded = new Set(form.getAll("exclude").map((e) => String(e).toLowerCase()));
  return {
    ok: true,
    people: found.people
      .filter((r) => !excluded.has(r.email))
      .map((r) => ({
        email: r.email,
        name: r.full_name || r.email,
        detail: [r.not_accepted ? NOT_ACCEPTED_LABEL[r.not_accepted].label : ACCOUNT_TYPE_LABEL[r.account_type], r.institution, r.joined ? null : "not signed up yet"].filter(Boolean).join(" · "),
      })),
  };
}

/** One person's copy of a scheduled group email or email to one person, exactly as they'd get it (login details as a sample). */
export async function previewScheduledGroupEmail(kind: "group" | "direct", fields: [string, string][], email: string): Promise<PreviewResult> {
  const { db, profile } = await requireAccess("send_email", "/admin/email");
  const form = formFromFields(fields, "send");
  const sender = senderLine(profile);
  const target = email.toLowerCase();
  if (kind === "direct") {
    const v = directSchema.safeParse({ ...Object.fromEntries(form), includeLogin: form.get("includeLogin") === "on" });
    if (!v.success) return { ok: false, error: "This email has a problem. Edit it to see what." };
    const { data } = await db.rpc("email_directory");
    const person = ((data ?? []) as { email: string; full_name: string | null; joined: boolean }[]).find((p) => p.email === v.data.to);
    if (!person) return { ok: false, error: "They're no longer on the list of people you can email." };
    const title = (await titlesFor(db, [person.email])).get(person.email);
    const e = buildEmail({ subject: v.data.subject, body: v.data.body, purpose: "direct", sender, name: person.full_name, joined: person.joined, title, login: v.data.includeLogin ? "sample" : null });
    return { ok: true, subject: e.subject, html: e.html };
  }
  const parsed = parseBroadcast(form);
  if (!parsed.success) return { ok: false, error: "This email has a problem. Edit it to see what." };
  const v = parsed.data;
  const found = await resolveRecipients(db, v);
  if (!found.ok) return { ok: false, error: "Could not load the recipients." };
  const r = found.people.find((p) => p.email === target);
  if (!r) return { ok: false, error: "They're no longer in the groups this goes to." };
  const title = r.abstract_title ?? (await titlesFor(db, [r.email])).get(r.email);
  const withLogin = v.includeLogin && v.purpose === "service" && !r.no_account;
  const e = buildEmail({ ...v, sender, name: r.full_name, joined: r.joined || withLogin, title, login: withLogin ? "sample" : null, noAccount: r.no_account });
  return { ok: true, subject: e.subject, html: e.html };
}

function formFromFields(fields: [string, string][], intent?: string) {
  const fd = new FormData();
  for (const [k, v] of Array.isArray(fields) ? fields : []) if (typeof k === "string" && typeof v === "string") fd.append(k, v);
  if (intent) fd.set("intent", intent);
  return fd;
}

/** Group email to chosen account types, optionally including selected delegates who haven't joined yet. */
export async function sendBroadcast(_: BroadcastResult, form: FormData): Promise<BroadcastResult> {
  const { db, user, profile } = await requireAccess("send_email", "/admin/email");
  const parsed = parseBroadcast(form);
  if (!parsed.success) {
    const fe: Record<string, string> = {};
    for (const i of parsed.error.issues) fe[String(i.path[0])] ??= i.message;
    return { ok: false, error: "Please check the highlighted fields.", fieldErrors: fe };
  }
  const v = parsed.data;
  if (!v.types.length && !v.notAccepted.length) return { ok: false, error: "Please check the highlighted fields.", fieldErrors: { types: "Choose at least one group." } };
  if (v.notAccepted.length && v.purpose === "marketing") return { ok: false, error: "The \"Presentation not accepted\" groups are for conference updates only. Choose \"Conference update\"." };
  const withSelected = v.includeSelected && v.purpose === "service";
  if (!v.statuses.length && !withSelected && !v.notAccepted.length) return { ok: false, error: "Please check the highlighted fields.", fieldErrors: { statuses: "Choose at least one account status, or include selected delegates." } };

  const found = await resolveRecipients(db, v);
  if (!found.ok) return { ok: false, error: "Could not load the recipients." };
  const excluded = new Set(form.getAll("exclude").map((e) => String(e).toLowerCase()));
  const recipients = found.people.filter((r) => !excluded.has(r.email));
  const waiting = recipients.filter((r) => !r.joined).length;

  if (v.intent === "preview")
    return {
      ok: true,
      count: recipients.length,
      message: `${recipients.length} ${recipients.length === 1 ? "person" : "people"} will receive this${waiting ? `, including ${waiting} selected ${waiting === 1 ? "delegate who hasn't" : "delegates who haven't"} set up an account yet` : ""}.`,
    };

  const sender = senderLine(profile);
  const withLogin = v.includeLogin && v.purpose === "service";
  if (withLogin && !loginDetailsAvailable()) return { ok: false, error: "Login details need SUPABASE_SERVICE_ROLE_KEY in Vercel. Add it and redeploy, or untick \"Include their login details\"." };
  if (v.intent === "test") {
    // A "Presentation not accepted" test shows the first person's abstract title, as theirs would.
    const sampleTitle = v.notAccepted.length ? (recipients.find((r) => r.abstract_title)?.abstract_title ?? "Their abstract title") : profile.presentationTitle;
    const e = buildEmail({ ...v, sender, name: profile.fullName, joined: true, title: sampleTitle, login: withLogin ? "sample" : null });
    const ok = await sendEmail({ to: user.email!, ...e, subject: `[Test] ${e.subject}` });
    return ok ? { ok: true, message: `A test has been sent to ${user.email}.${withLogin ? " It shows where each person's login details will go." : ""}` } : { ok: false, error: "Email isn't set up yet. Add the Resend settings in Vercel first." };
  }

  if (!recipients.length) return { ok: false, error: found.people.length ? "Everyone in those groups has been unticked." : "Nobody matches those groups." };
  if (v.intent === "schedule")
    return saveScheduled({ db, user, profile }, form, {
      kind: "group",
      subject: v.subject,
      audience: groupAudience(v, withSelected, found.people.length - recipients.length),
      count: recipients.length,
      sender,
    });
  const titles = await titlesFor(db, recipients.map((r) => r.email));
  // For "Presentation not accepted", {title} is the abstract they submitted.
  for (const r of recipients) if (r.abstract_title) titles.set(r.email, r.abstract_title);
  // Nobody without a place gets an account made for them.
  const logins = withLogin ? await prepareLogins(recipients.filter((r) => !r.no_account)) : null;
  if (withLogin && !logins) return { ok: false, error: "Could not prepare login details. Check SUPABASE_SERVICE_ROLE_KEY in Vercel." };
  const delivered = await sendBatch(
    recipients.map((r) => {
      const e = buildEmail({ ...v, sender, name: r.full_name, joined: r.joined || Boolean(logins?.get(r.email)), title: titles.get(r.email), login: logins?.get(r.email) ?? null, noAccount: r.no_account });
      return { to: r.email, ...e };
    }),
  );
  await db.from("email_broadcasts").insert({
    sent_by: user.id,
    sender_name: sender,
    subject: v.subject,
    body: v.body,
    purpose: v.purpose,
    audience_types: v.types,
    audience_statuses: v.statuses,
    include_selected: withSelected,
    audience_note: v.notAccepted.length ? v.notAccepted.map((g) => NOT_ACCEPTED_LABEL[g].label).join(", ") : null,
    recipient_count: recipients.length,
    delivered_count: delivered,
  });
  revalidatePath("/admin/email");
  if (!delivered) return { ok: false, error: "Nothing was sent. Check that email is set up in Vercel." };
  return { ok: true, message: `Sent to ${delivered} of ${recipients.length} people.` };
}

const directSchema = z.object({
  to: z.string().trim().toLowerCase().email("Choose who to email."),
  subject: z.string().trim().min(3, "Write a subject.").max(160),
  body: z.string().trim().min(10, "Write your message.").max(10000),
  includeLogin: z.boolean(),
  intent: z.enum(["test", "send", "schedule"]),
});

/** Email one delegate. Only people with an account or on the selected list can be chosen. */
export async function sendDirectEmail(_: ActionResult, form: FormData): Promise<ActionResult> {
  const { db, user, profile } = await requireAccess("send_email", "/admin/email");
  const parsed = directSchema.safeParse({ ...Object.fromEntries(form), includeLogin: form.get("includeLogin") === "on" });
  if (!parsed.success) {
    const fe: Record<string, string> = {};
    for (const i of parsed.error.issues) fe[String(i.path[0])] ??= i.message;
    return { ok: false, error: "Please check the highlighted fields.", fieldErrors: fe };
  }
  const v = parsed.data;
  const { data, error } = await db.rpc("email_directory");
  if (error) return { ok: false, error: "Could not load the delegate list." };
  const person = ((data ?? []) as { email: string; full_name: string | null; joined: boolean }[]).find((p) => p.email === v.to);
  if (!person) return { ok: false, fieldErrors: { to: "Choose someone from the list. You can only email delegates and people on the selected list." } };
  const sender = senderLine(profile);
  if (v.includeLogin && !loginDetailsAvailable()) return { ok: false, error: "Login details need SUPABASE_SERVICE_ROLE_KEY in Vercel. Add it and redeploy, or untick \"Include their login details\"." };
  const title = (await titlesFor(db, [person.email])).get(person.email);

  if (v.intent === "test") {
    const e = buildEmail({ subject: v.subject, body: v.body, purpose: "direct", sender, name: person.full_name, joined: person.joined, title, login: v.includeLogin ? "sample" : null });
    const ok = await sendEmail({ to: user.email!, ...e, subject: `[Test] ${e.subject}` });
    return ok ? { ok: true, message: `A test has been sent to ${user.email}.` } : { ok: false, error: "Email isn't set up yet. Add the Resend settings in Vercel first." };
  }
  if (v.intent === "schedule")
    return saveScheduled({ db, user, profile }, form, {
      kind: "direct",
      subject: v.subject,
      audience: `To ${person.full_name ? `${person.full_name} (${person.email})` : person.email}${v.includeLogin ? " · with login details" : ""}`,
      count: 1,
      sender,
    });
  const logins = v.includeLogin ? await prepareLogins([{ email: person.email, joined: person.joined, account_type: (person as { account_type?: AccountType }).account_type }]) : null;
  if (v.includeLogin && !logins) return { ok: false, error: "Could not prepare login details. Check SUPABASE_SERVICE_ROLE_KEY in Vercel." };
  const login = logins?.get(person.email) ?? null;
  const content = buildEmail({ subject: v.subject, body: v.body, purpose: "direct", sender, name: person.full_name, joined: person.joined || Boolean(login), title, login });
  const ok = await sendEmail({ to: person.email, replyTo: user.email ?? undefined, ...content });
  await db.from("email_broadcasts").insert({
    sent_by: user.id,
    sender_name: sender,
    subject: v.subject,
    body: v.body,
    purpose: "service",
    audience_types: [],
    audience_statuses: [],
    recipient_email: person.email,
    recipient_count: 1,
    delivered_count: ok ? 1 : 0,
  });
  revalidatePath("/admin/email");
  return ok ? { ok: true, message: `Sent to ${person.full_name || person.email}.` } : { ok: false, error: "Nothing was sent. Check that email is set up in Vercel." };
}

const offerSchema = z.object({
  source: z.enum(["account", "list"]),
  id: z.string().uuid(),
  notify: z.boolean(),
});

/**
 * Moves someone from the oral waiting list to oral presenter. For people with an
 * account this approves them as an oral presenter (so My Hub asks them to confirm
 * and upload slides). For people on the selected list who haven't logged in yet,
 * it changes their entry so they become an oral presenter when they do.
 */
export async function offerOralSlot(_: ActionResult, form: FormData): Promise<ActionResult> {
  const { db } = await requireAccess("review_accounts", "/admin/attendance");
  const parsed = offerSchema.safeParse({ source: form.get("source"), id: form.get("id"), notify: form.get("notify") === "on" });
  if (!parsed.success) return { ok: false, error: "Something went wrong. Refresh the page and try again." };
  const v = parsed.data;

  let to: { email: string; name: string | null } | null = null;
  // Someone on the waiting list as an extra role (for example a committee member)
  // keeps their other roles: only the waiting list role becomes oral presenter.
  const table = v.source === "account" ? "profiles" : "delegate_roster";
  const { data: holder } = await db.from(table).select("*").eq("id", v.id).maybeSingle();
  if (holder && holder.account_type !== "oral_waitlist" && ((holder.extra_types ?? []) as AccountType[]).includes("oral_waitlist")) {
    const roles = splitRoles(rolesOf(holder.account_type, holder.extra_types).map((t) => (t === "oral_waitlist" ? "oral_presenter" : t)));
    if ("error" in roles) return { ok: false, error: roles.error };
    const { error } = await db.from(table).update({ account_type: roles.main, extra_types: roles.extra }).eq("id", v.id);
    if (error) return { ok: false, error: "Could not move them. Please try again." };
    to = { email: holder.email, name: holder.full_name };
  } else if (v.source === "account") {
    const { data: person } = await db.from("profiles").select("account_type").eq("id", v.id).maybeSingle();
    if (person?.account_type !== "oral_waitlist") return { ok: false, error: "This person is no longer on the oral waiting list." };
    const { data, error } = await db.rpc("review_account", { target: v.id, new_status: "approved", new_type: "oral_presenter", note: null });
    if (error) return { ok: false, error: "Could not move them. Please try again." };
    const p = Array.isArray(data) ? data[0] : data;
    if (p?.email) {
      to = { email: p.email, name: p.full_name };
      // Keep their selected-list entry in step, so the list and the account agree.
      await db.from("delegate_roster").update({ account_type: "oral_presenter" }).eq("email", p.email.toLowerCase()).eq("account_type", "oral_waitlist");
    }
  } else {
    const { data, error } = await db
      .from("delegate_roster")
      .update({ account_type: "oral_presenter" })
      .eq("id", v.id)
      .eq("account_type", "oral_waitlist")
      .select("email, full_name")
      .maybeSingle();
    if (error) return { ok: false, error: "Could not move them. Please try again." };
    if (!data) return { ok: false, error: "This person is no longer on the oral waiting list." };
    to = { email: data.email, name: data.full_name };
  }

  let emailed = false;
  if (v.notify && to) emailed = await sendEmail({ to: to.email, ...oralSlotEmail({ siteUrl: SITE_URL, name: to.name }) });
  revalidatePath("/admin/accounts");
  revalidatePath("/admin");
  // They leave the waiting list, so the confirmation is shown at the top of the page.
  const params = new URLSearchParams({ offered: to?.name || "They", mail: v.notify ? (emailed ? "sent" : "off") : "no" });
  redirect(`/admin/attendance?${params}`);
}

const templateSchema = z.object({
  id: z.string().regex(/^[a-z0-9-]{2,60}$/),
  subject: z.string().trim().min(3, "Write a subject.").max(160),
  body: z.string().trim().min(10, "Write your message.").max(10000),
  types: z.array(z.enum(ACCOUNT_TYPES as [AccountType, ...AccountType[]])),
  notAccepted: z.array(z.enum(NOT_ACCEPTED_GROUPS as [NotAcceptedGroup, ...NotAcceptedGroup[]])),
  statuses: z.array(z.enum(["pending", "approved", "waitlisted", "declined"])),
  includeSelected: z.boolean(),
  login: z.boolean(),
});

/**
 * Saves the committee's own version of a Group email template: subject,
 * message, recipients and whether login details are included. Everyone who
 * can send group emails then starts from this version.
 */
export async function saveEmailTemplate(input: z.input<typeof templateSchema>): Promise<ActionResult> {
  const { db, user, profile } = await requireAccess("send_email", "/admin/email");
  const parsed = templateSchema.safeParse(input);
  if (!parsed.success) {
    const fe: Record<string, string> = {};
    for (const i of parsed.error.issues) fe[String(i.path[0])] ??= i.message;
    return { ok: false, error: fe.subject || fe.body || "Could not save the template.", fieldErrors: fe };
  }
  const v = parsed.data;
  const base = EMAIL_PRESETS.find((p) => p.id === v.id);
  if (!base) return { ok: false, error: "That template no longer exists." };
  const { error } = await db.from("email_templates").upsert({
    id: v.id,
    name: base.name,
    use_note: base.use,
    subject: v.subject,
    body: v.body,
    audience: { types: v.types, statuses: v.statuses, includeSelected: v.includeSelected, notAccepted: v.notAccepted },
    login: v.login,
    updated_by: user.id,
    updated_name: profile.fullName ?? "",
  });
  if (error) return { ok: false, error: "Could not save the template. If this is the first time, run setup file 48 in Supabase." };
  revalidatePath("/admin/email");
  return { ok: true, message: `Saved. "${base.name}" now starts from your version.` };
}

/** Puts a template back to the original wording. */
export async function resetEmailTemplate(id: string): Promise<ActionResult> {
  const { db } = await requireAccess("send_email", "/admin/email");
  if (!/^[a-z0-9-]{2,60}$/.test(id)) return { ok: false, error: "Could not reset the template." };
  const { error } = await db.from("email_templates").delete().eq("id", id);
  if (error) return { ok: false, error: "Could not reset the template." };
  revalidatePath("/admin/email");
  return { ok: true, message: "Back to the original wording." };
}
