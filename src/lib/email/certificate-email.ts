import { escapeHtml, renderEmail } from "./template";
import type { LoginDetails } from "@/lib/accounts/login-details";
import { CERT_ORDER, certificateWording, recognitionOf, signatoriesFor, committeeRole, isExecCommittee, cleanTitle, prizeOf, type CertDetail, type CertEdition, type CertKind, type CertPart } from "@/lib/certificates/kinds";

/**
 * "Your certificate is ready": one email per person, written around what
 * they did on the day. A prize winner is congratulated on their prize, a
 * presenter thanked for their talk or poster by name, a keynote speaker for
 * their keynote, a workshop lead for their workshop, a judge for judging, the
 * committee for running it, and delegates for coming. Someone with several
 * parts is thanked for the two that mean most; their one certificate names
 * them all. Pure, so the preview and the sent email are the same.
 */
export interface CertEmailCert {
  kind: CertKind;
  detail: CertDetail;
}

/** Someone's certificate, as the email needs it. */
export interface CertEmailCertificate {
  /** As printed: one of the signatories isn't told they signed their own. */
  name?: string;
  parts: CertPart[];
  positions: string[];
  serial: string | null;
}

export interface CertEmailInput {
  siteUrl: string;
  firstName: string | null;
  cert: CertEmailCertificate;
  ed: CertEdition;
  /** The post-conference hub asks anyone who hasn't given feedback for it first, so say so. */
  feedbackFirst?: boolean;
  /** A line from the committee, shown after the thanks. */
  note?: string;
  /** "Nevin Essel Boakye, Vice president" */
  sender?: string;
  /**
   * Their certificate is attached to the email as a PDF: speakers, workshop
   * leads and judges, and anyone without an account.
   */
  attached?: boolean;
  /**
   * How they sign in, for professionals: a new account's temporary password,
   * or a reminder that they sign in with their own. "sample" in a test.
   * Without it, someone with an attached certificate isn't sent to pages that
   * need signing in.
   */
  login?: LoginDetails | "sample" | null;
  /**
   * The post-conference booklet's public page, once it's switched on: the
   * email then announces the booklet as well and shows them the way to it.
   */
  booklet?: string | null;
}

/** Speakers, workshop leads and judges: their certificate is attached, with login details. */
export const isProfessional = (parts: CertEmailCert[]) => parts.some((c) => c.kind === "speaker" || c.kind === "workshop" || c.kind === "judge");

/**
 * The prizes someone is to receive: a winner's or a runner-up's, from the
 * website's own record of winners (Presenters page). Highly Commended is a
 * commendation without a prize, so it isn't counted.
 */
export function prizesToReceive(parts: CertEmailCert[]) {
  return parts
    .filter((c) => c.kind === "award")
    .map((c) => ({ ref: (c as Partial<CertPart>).ref ?? c.detail.presentation ?? "", p: prizeOf(c.detail), title: cleanTitle(c.detail.title) }))
    .filter((x): x is { ref: string; p: NonNullable<ReturnType<typeof prizeOf>>; title: string } => x.p !== null && x.p.award !== "highly_commended")
    .map(({ ref, p, title }) => ({ ref, award: p.award, prize: p.prize, place: p.place, title }));
}

/** The part of someone's day an email leads with. */
export type CertEmailLead = "award" | "presentation_oral" | "presentation_poster" | "keynote" | "speaker" | "workshop" | "judge" | "committee" | "attendance";

export const CERT_EMAIL_LEADS: { id: CertEmailLead; label: string }[] = [
  { id: "award", label: "Prize winners" },
  { id: "presentation_oral", label: "Oral presenters" },
  { id: "presentation_poster", label: "Poster presenters" },
  { id: "keynote", label: "Keynote speakers" },
  { id: "speaker", label: "Speakers" },
  { id: "workshop", label: "Workshop leads" },
  { id: "judge", label: "Judges" },
  { id: "committee", label: "Organising committee" },
  { id: "attendance", label: "Delegates" },
];

export /**
 * How the email greets them: by title and surname when their certificate
 * carries a title ("Dear Dr Prayle", "Dear Professor O'Brien"), otherwise by
 * first name.
 */
const certificateGreeting = (account: string | null, printed: string) => {
  const titled = printed.trim().match(/^(dr|prof|professor|sir|dame)\.?\s+(.+)$/i);
  if (titled) {
    const t = titled[1].toLowerCase();
    const title = t === "dr" ? "Dr" : t === "sir" ? "Sir" : t === "dame" ? "Dame" : "Professor";
    const words = titled[2].trim().split(/\s+/);
    // Sir and Dame go with the first name; everyone else with the surname.
    return `${title} ${title === "Sir" || title === "Dame" ? words[0] : words[words.length - 1]}`;
  }
  const words = (account || printed).trim().split(/\s+/);
  const titles = /^(dr|prof|professor|mr|mrs|ms|miss|mx|sir|dame)\.?$/i;
  return words.find((w) => !titles.test(w)) ?? null;
};

const sorted = (certs: CertEmailCert[]) => [...certs].sort((a, b) => CERT_ORDER.indexOf(a.kind) - CERT_ORDER.indexOf(b.kind));

function leadOf(c: CertEmailCert): CertEmailLead {
  if (c.kind === "presentation") return c.detail.presentation === "poster" ? "presentation_poster" : "presentation_oral";
  if (c.kind === "speaker") return c.detail.keynote === false ? "speaker" : "keynote";
  return c.kind;
}

/**
 * Every group someone belongs to, by what they did on the day. Their email
 * is written for one of them (the lead), and thanks them for the rest.
 */
export function certificateEmailGroups(certs: CertEmailCert[]): CertEmailLead[] {
  return [...new Set(sorted(certs).map(leadOf))];
}

/** What the email leads with: the most distinctive part they played. */
export function certificateEmailLead(certs: CertEmailCert[]): CertEmailLead {
  const first = sorted(certs)[0];
  return first ? leadOf(first) : "attendance";
}

const q = (t: string) => `“${escapeHtml(t)}”`;

const TEAM: Record<string, string> = {
  president: "as President",
  vice_president: "as Vice President",
  executive_committee: "on the executive committee",
  academic_team: "in the Academic Team of the Supporting Committee",
  publicity_team: "in the Publicity Team of the Supporting Committee",
  finance_team: "in the Finance Team of the Supporting Committee",
  logistics_team: "in the Logistics Team of the Supporting Committee",
  supporting_committee: "on the Supporting Committee",
};

/** A paragraph of thanks for one part of their day. Trusted HTML. */
function thanks(c: CertEmailCert, ed: CertEdition, first: boolean, positions: string[]): string {
  const d = c.detail;
  const title = cleanTitle(d.title);
  const also = first ? "" : "And thank you ";
  const cap = (s: string) => (first ? s.charAt(0).toUpperCase() + s.slice(1) : s);
  switch (leadOf(c)) {
    case "award": {
      const p = prizeOf(d);
      const prize = p?.prize ?? "prize";
      if (p?.award === "highly_commended")
        return `${first ? "Congratulations" : "And congratulations"} on being <strong>Highly Commended</strong> for the <strong>${escapeHtml(prize)}</strong> prize${title ? ` with ${q(title)}` : ""}. In a very strong field, the judges singled out your work, and we're absolutely delighted to recognise it with a Certificate of Achievement. You should be really proud.`;
      const won = p?.award === "winner" ? `winning the <strong>${escapeHtml(prize)}</strong> prize` : `being named <strong>${escapeHtml(p?.place ?? "a prize winner")}</strong> for the <strong>${escapeHtml(prize)}</strong> prize`;
      return `${first ? "Congratulations" : "And congratulations"} on ${won}${title ? ` for ${q(title)}` : ""}. In a very strong field, your work stood out to the judges, and we're absolutely delighted to recognise it with a Certificate of Achievement. You should be really proud.`;
    }
    case "presentation_oral":
      return `${also || "Thank you "}for presenting your research${title ? `, ${q(title)},` : ""} in the oral sessions. Sharing your work in front of peers, clinicians and judges takes real preparation and courage, and it's exactly what INSPIRE is for. It was a pleasure to have you on the programme.`;
    case "presentation_poster":
      return `${also || "Thank you "}for presenting your poster${title ? `, ${q(title)}` : ""}. The poster sessions are where so many of the day's best conversations happen, and your work was a real part of that. We hope you enjoyed the conversations as much as we enjoyed having you there.`;
    case "keynote":
      return `${also || "Thank you so much "}for delivering your keynote${title ? `, ${q(title)}` : ""}. Your talk helped set the tone for the whole day, and gave our delegates, many of them taking their first steps in research, a real sense of what's possible. It meant a great deal to all of us to have you with us.`;
    case "speaker":
      return `${also || "Thank you so much "}for speaking at INSPIRE ${ed.year}. Giving your time to share your experience with the next generation of researchers means a great deal to our delegates, and to every one of us on the committee.`;
    case "workshop":
      return `${also || "Thank you so much "}for designing and leading the workshop${title ? ` ${q(title)}` : ""}. We know how much preparation a hands-on session takes, and workshops like yours are some of the most valued parts of the day for our delegates. We're truly grateful you gave your time and expertise to them.`;
    case "judge":
      return `${also || "Thank you so much "}for judging at INSPIRE ${ed.year}. Your careful assessment, and the feedback you gave our presenters, help students grow as researchers and make the prizes mean something. We're very grateful for your time and generosity.`;
    case "committee": {
      const { positions: named, team } = committeeRole(d, positions.length ? positions : d.position?.trim() ? [d.position.trim()] : []);
      const list = named.map((x) => `<strong>${escapeHtml(x)}</strong>`);
      const as = list.length ? `as ${list.length > 1 ? `${list.slice(0, -1).join(", ")} and ${list[list.length - 1]}` : list[0]}` : "";
      const role = isExec(d)
        ? as ? `${as} on the organising committee` : (TEAM[d.team ?? ""] ?? "on the organising committee")
        : as ? `${as} ${team ? `in the ${team} of the Supporting Committee` : "on the Supporting Committee"}` : (TEAM[d.team ?? ""] ?? "on the Supporting Committee");
      // The executive committee planned it for months; everyone else is thanked for their contribution.
      if (isExec(d))
        return `${also || "Thank you "}for everything you did ${role}. INSPIRE ${ed.year} happened because of the months of planning you and the team put in, long before and long after the day itself. It has been a privilege to build it with you.`;
      return `${also || "Thank you "}for your contribution ${role}. The time and care you gave helped make INSPIRE ${ed.year} the day it was, and the whole committee is so grateful for it.`;
    }
    case "attendance":
    default:
      return cap(`${also || "thank you "}for joining us at ${escapeHtml(ed.venueName)} for INSPIRE ${ed.year}${ed.theme ? `: <em>${escapeHtml(ed.theme)}</em>` : ""}. It was lovely to have you with us, and we hope the keynotes, presentations and workshops sparked ideas you'll carry into your own work.`);
  }
}

const isExec = (d: CertDetail) => isExecCommittee(d);

const SUBJECT: Record<CertEmailLead, (year: number) => string> = {
  award: (y) => `Congratulations: your INSPIRE ${y} prize certificate is ready`,
  presentation_oral: (y) => `Thank you for presenting at INSPIRE ${y}: your certificate is ready`,
  presentation_poster: (y) => `Thank you for presenting at INSPIRE ${y}: your certificate is ready`,
  keynote: (y) => `Thank you for your keynote at INSPIRE ${y}: your certificate is ready`,
  speaker: (y) => `Thank you for speaking at INSPIRE ${y}: your certificate is ready`,
  workshop: (y) => `Thank you for leading a workshop at INSPIRE ${y}: your certificate is ready`,
  judge: (y) => `Thank you for judging at INSPIRE ${y}: your certificate is ready`,
  committee: (y) => `Thank you for making INSPIRE ${y} happen: your certificate is ready`,
  attendance: (y) => `Your INSPIRE ${y} certificate is ready to download`,
};

export function certificateEmail(input: CertEmailInput) {
  const certs = sorted(input.cert.parts);
  const lead = certificateEmailLead(certs);
  const { ed, siteUrl } = input;
  const login = input.attached ? (input.login ?? null) : null;
  const hub = `${siteUrl}/portal/certificates`;
  const site = siteUrl.replace(/^https?:\/\//, "");
  const booklet = input.booklet?.trim() || null;
  const bookletShort = booklet?.replace(/^https?:\/\//, "") ?? "";
  // What signing in gives them: the booklet is open to everyone once it's out.
  const forSignIn = `${booklet ? "" : "the post-conference booklet, "}photos from the day, the conference feedback form and your certificate in 3D`;

  // Thank them for the two parts of their day that mean most (attendance
  // goes without saying once they presented, spoke or judged).
  const parts: CertEmailCert[] = [];
  for (const c of certs) {
    if (parts.length === 2) break;
    if (parts.some((p) => leadOf(p) === leadOf(c))) continue;
    if (c.kind === "attendance" && parts.length) continue;
    // A prize winner is already thanked for the presentation it was for.
    if (c.kind === "presentation" && parts.some((p) => p.kind === "award" && p.detail.presentation === c.detail.presentation)) continue;
    parts.push(c);
  }
  const w = certificateWording(input.cert, ed);
  const pro = isProfessional(certs);
  const several = w.roles.length > 1;

  // Special recognition: the committee's own words take the place of the usual thanks.
  const rec = recognitionOf(input.cert.parts);
  const own = rec.email
    ? rec.email
        .split(/\n\s*\n/)
        .map((x) => escapeHtml(x.trim()).replace(/\n/g, "<br>"))
        .filter(Boolean)
    : null;
  // Nobody signs their own; a special recognition is given by the committee as a whole.
  const signers = signatoriesFor(input.cert.name);
  const signedBy = signers.length > 2 ? `${signers.slice(0, -1).join(", ")} and ${signers[signers.length - 1]}` : signers.join(" and ");
  const signed = `It's signed by ${signedBy}${rec.text && signers.length < 3 ? " on behalf of the INSPIRE Committee" : ""}, and carries a unique number so anyone can confirm it's genuine.`;
  const paragraphs = [
    `Dear ${escapeHtml(input.firstName?.trim() || "colleague")},`,
    // After the committee's own words, thanks for anything else they did on the day, such as judging.
    ...(own ? [...own, ...parts.filter((c) => c.kind !== "committee" && c.kind !== "attendance").map((c) => thanks(c, ed, false, input.cert.positions))] : parts.map((c, i) => thanks(c, ed, i === 0, input.cert.positions))),
    // Prize winners hear how their prize reaches them.
    ...(prizesToReceive(input.cert.parts).length
      ? [`We'll be in touch with you by a separate email at a later date about receiving your ${prizesToReceive(input.cert.parts).length > 1 ? "prizes" : "prize"}, so please keep an eye on your inbox (and your junk folder, just in case).`]
      : []),
    ...(input.note?.trim() ? [escapeHtml(input.note.trim()).replace(/\n/g, "<br>")] : []),
    input.attached
      ? `Your certificate is attached to this email as a PDF, ready to print or keep.${several ? " It names every part you played on the day." : ""} ${signed}`
      : `Your certificate is now live in My Hub and ready to download.${several ? " It names every part you played on the day." : ""} ${signed}`,
    ...(booklet
      ? [
          `The <strong>INSPIRE ${ed.year} post-conference booklet</strong> is out too. It brings the whole day together in one place: the abstracts, the prize winners and the highlights. You can read it online at <a href="${booklet}" style="color:#1a3154;font-weight:600;">${escapeHtml(bookletShort)}</a>, turning its pages like a printed copy. It's open to everyone, with no need to sign in, so please share it with friends and colleagues.`,
        ]
      : []),
    ...(login
      ? [
          // Only someone whose account was made for this email is told it was set up for them.
          login !== "sample" && login.kind === "existing"
            ? `You can also log in to your INSPIRE Lincoln account for ${forSignIn}. As a reminder, your login details are below: the email address this was sent to, and the password you chose.`
            : login !== "sample" && !login.isNew
              ? `You can also log in to your INSPIRE Lincoln account for ${forSignIn}. Your login details are below. As you hadn't chosen your own password yet, there's a new temporary one, and you'll be asked to choose your own when you log in.`
              : `We've also set up an INSPIRE Lincoln account for you, with the details below. Sign in for ${forSignIn}. You'll be asked to choose your own password the first time.`,
        ]
      : []),
  ];

  const workshops = certs.filter((c) => c.kind === "workshop").map((c) => cleanTitle(c.detail.title)).filter(Boolean);
  const checklist = [
    {
      title: `${w.label}: ${w.summary}`,
      detail:
        [w.title ? `“${w.title}”` : null, ...workshops.map((t) => `“${t}”`), input.cert.serial ? `Certificate no. ${input.cert.serial}` : null].filter(Boolean).join(" · ") || undefined,
    },
    ...(booklet
      ? [
          {
            title: `Post-conference booklet: out now`,
            detail: `Open to everyone at ${bookletShort}. ${input.attached && !login ? "No sign-in needed." : "No sign-in needed: your certificate stays private in My Hub."}`,
          },
        ]
      : []),
  ];

  const verifyUrl = input.cert.serial ? `${siteUrl}/verify/${input.cert.serial}` : `${siteUrl}/verify`;
  const tips = input.attached
    ? [
        `<strong>Add it to LinkedIn</strong> under Licences &amp; certifications: ${escapeHtml(w.label)}, issued by INSPIRE Lincoln${input.cert.serial ? `, credential ID ${escapeHtml(input.cert.serial)}` : ""}, with the link <a href="${verifyUrl}" style="color:#1a3154;font-weight:600;">${verifyUrl.replace(/^https?:\/\//, "")}</a>.`,
        `<strong>Use it on your CV and in your portfolio.</strong> Anyone can confirm it at <a href="${verifyUrl}" style="color:#1a3154;font-weight:600;">${site}/verify</a>.`,
        login
          ? `<strong>Check your name.</strong> If you'd like it printed differently, with an accent or a title, change it in My Hub and download it again, or just reply to this email.`
          : `<strong>Check your name.</strong> If you'd like it printed differently, with an accent or a title, just reply to this email and we'll send you a new one.`,
        `<strong>Print it</strong> in colour on A4 landscape, or keep the PDF.${login ? " In My Hub you can also turn it over in 3D and watch the gold foil catch the light." : ""}`,
      ]
    : [
    `<strong>Add it to LinkedIn</strong> in one click from My Hub. The certificate number and a link to check it are filled in for you.`,
    `<strong>Use it on your CV and in your portfolio.</strong> Anyone can confirm it at <a href="${siteUrl}/verify" style="color:#1a3154;font-weight:600;">${site}/verify</a>.`,
    `<strong>Check your name.</strong> If you'd like it printed differently, with an accent or a title such as Dr, change it in My Hub and download again.`,
    `<strong>Print it</strong> in colour on A4 landscape, or keep the PDF. In My Hub you can also turn it over in 3D and watch the gold foil catch the light.`,
      ];

  const link = (href: string, text: string) => `<a href="${siteUrl}${href}" style="color:#1a3154;font-weight:600;">${text}</a>`;
  const closing = [
    // Speakers, leads and judges are asked for feedback (the research study is
    // for delegates); without a way to sign in, nothing points to My Hub.
    ...(login ? [`If you have a couple of minutes, we'd be grateful for your thoughts in the ${link("/portal/after?form=1", "conference feedback")}. It helps us make INSPIRE ${ed.year + 1} even better.`] : []),
    ...(input.attached ? [] : [`If you haven't already, please fill in the ${link("/portal/after?form=1", "conference feedback")} and the short ${link("/portal/research/post", "questionnaire for the INSPIRE research study")}. Each takes a couple of minutes, and they help us make INSPIRE ${ed.year + 1} even better.`,
    ...(input.feedbackFirst ? [] : [`Photos from the day are in the ${link("/portal/gallery", "gallery")}, and you're welcome to add your own.`])]),
    pro
      ? `It was a real privilege to have you with us, and we very much hope to welcome you back for INSPIRE ${ed.year + 1}.`
      : `We hope to see you again at INSPIRE ${ed.year + 1}.`,
    `From all of us on the committee, we wish you a very happy holiday season and a restful break.`,
    `With warmest thanks,<br>${input.sender ? `${escapeHtml(input.sender)}<br>` : ""}On behalf of the INSPIRE Lincoln organising committee`,
  ];

  const e = renderEmail({
    siteUrl,
    preheader: `${input.attached ? `Your certificate from INSPIRE ${ed.year} is attached, ready to print and share.` : `Your certificate from INSPIRE ${ed.year} is ready to download, print and share.`}${booklet ? " The post-conference booklet is out too." : ""}`,
    eyebrow: booklet ? `INSPIRE ${ed.year} · Certificates & booklet` : `INSPIRE ${ed.year} · Certificates`,
    heading: lead === "award" ? "Congratulations, and thank you" : input.firstName?.trim() ? `Thank you, ${input.firstName.trim()}` : "Thank you",
    paragraphs,
    checklist,
    details:
      login === "sample"
        ? [
            { label: "Website", value: `${site}/login` },
            { label: "Email", value: "their email address" },
            { label: "Temporary password", value: "made for each person when you send (or their own, if they've chosen one)" },
          ]
        : login
          ? [
              { label: "Website", value: `${site}/login` },
              { label: "Email", value: login.email },
              login.kind === "temporary"
                ? { label: "Temporary password", value: login.password }
                : { label: "Password", value: "the one you chose. Forgotten it? Use \"Forgotten your password?\" on the login page." },
            ]
          : undefined,
    cta: login ? { label: "Log in to My Hub", url: `${siteUrl}/login` } : input.attached ? { label: "See it on the check page", url: verifyUrl } : { label: "Download your certificate", url: hub },
    notes: [{ title: "Make the most of it", body: `<ul style="margin:0;padding-left:18px;">${tips.map((t) => `<li style="margin:0 0 6px;">${t}</li>`).join("")}</ul>` }],
    callout: booklet
      ? {
          title: "Out now: the post-conference booklet",
          body: `<p style="margin:0 0 10px;">Flick through it page by page, or pick it up and turn it round in 3D. It works on your phone too.</p> <a href="${booklet}" style="display:inline-block;padding:10px 18px;background:#1a3154;border-radius:3px;color:#f6f3ec;font-weight:600;text-decoration:none;">Read the booklet</a>`,
        }
      : undefined,
    closing,
    footnote: login && login !== "sample" && login.kind === "temporary"
      ? `Keep this email private. The temporary password only works until you choose your own, which you'll be asked to do when you first log in.`
      : input.attached
      ? `You're getting this because you took part in INSPIRE ${ed.year}. Your certificate is the PDF attached to this email.`
      : `You're getting this because you took part in INSPIRE ${ed.year}. Sign in with the email address this was sent to.`,
  });
  const committee = certs.find((c) => c.kind === "committee");
  const base = rec.email || rec.text ? `With thanks from INSPIRE ${ed.year}: your Certificate of Recognition` : lead === "committee" && committee && !isExec(committee.detail) ? `Thank you for your contribution to INSPIRE ${ed.year}: your certificate is ready` : SUBJECT[lead](ed.year);
  // With the booklet out, the subject says both are ready.
  const subject = !booklet
    ? base
    : lead === "attendance" && !(rec.email || rec.text)
      ? `Your INSPIRE ${ed.year} certificate and post-conference booklet are ready`
      : base.endsWith("your certificate is ready")
        ? base.replace(/your certificate is ready$/, "your certificate and the booklet are ready")
        : `${base}, and the conference booklet`;
  return { subject, lead, ...e };
}
