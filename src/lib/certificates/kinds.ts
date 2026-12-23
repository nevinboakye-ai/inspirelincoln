/**
 * Certificates: what each kind is called and what it says. Shared by the
 * certificate itself, My Hub, the committee dashboard, the verify page and
 * the "your certificate is ready" email, so they always agree.
 *
 * Who gets which certificate is decided in the database
 * (supabase/migrations/20261231000000_certificates.sql).
 */
import { AWARD_LABEL, PRIZE_NAME, isAward, type Award } from "@/lib/awards";

export const CERT_KINDS = ["attendance", "presentation", "award", "judge", "speaker", "workshop", "committee"] as const;
export type CertKind = (typeof CERT_KINDS)[number];
export const isCertKind = (v: unknown): v is CertKind => typeof v === "string" && (CERT_KINDS as readonly string[]).includes(v);

/** The order certificates are listed in: the most distinctive first. */
export const CERT_ORDER: CertKind[] = ["award", "presentation", "speaker", "workshop", "judge", "committee", "attendance"];

/** What the database returns about one certificate. */
export interface CertDetail {
  presentation?: "oral" | "poster";
  title?: string | null;
  award?: string | null;
  citation?: string | null;
  number?: number | null;
  keynote?: boolean;
  /** Committee: the most senior team they're on (an account type). */
  team?: string | null;
  /** Committee: their position, e.g. "Conference Chair". */
  position?: string | null;
}

export interface CertificateData {
  kind: CertKind;
  ref: string;
  name: string;
  detail: CertDetail;
  serial: string | null;
  issuedAt: string | null;
}

/** The conference the certificate is for. */
export interface CertEdition {
  year: number;
  theme: string;
  /** ISO date (yyyy-mm-dd). */
  date: string;
  venueName: string;
  venueInstitution: string;
}

/** A run of text in the body of a certificate. */
export type Run = { text: string; style?: "bold" | "italic" };

export interface CertWording {
  /** Small capitals above the title, e.g. "Oral presenter". */
  kicker: string;
  /** "Certificate of …" */
  of: "Attendance" | "Presentation" | "Achievement" | "Appreciation";
  /** Printed round the seal. */
  sealLabel: string;
  /** The sentence after the name. */
  body: Run[];
  /** A talk, poster or workshop title printed on its own line, in quotes. */
  title: string | null;
  /** Short label for lists, e.g. "Certificate of Presentation (oral)". */
  label: string;
  /** One line about what it's for, for lists and the verify page. */
  summary: string;
}

export function conferenceName(year: number) {
  return `INSPIRE Lincoln ${year} National Medical Research Conference`;
}

export function formatCertDate(iso: string) {
  const d = new Date(`${iso}T12:00:00Z`);
  return new Intl.DateTimeFormat("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).format(d).replace(",", "");
}

const tidy = (s: string | null | undefined) => (s ?? "").replace(/\s+/g, " ").trim();

/** Strips quotes and a final full stop people sometimes type round titles. */
export function cleanTitle(s: string | null | undefined): string | null {
  const t = tidy(s).replace(/^["'“‘]+|["'”’]+$/g, "").replace(/\.$/, "").trim();
  return t || null;
}

const PRESENTER = { oral: "oral presenter", poster: "poster presenter" } as const;

/** Every word with a capital, for prize names on the certificate ("Best Oral Presentation"). */
const titleCase = (s: string) => s.replace(/\b([a-z])/g, (m) => m.toUpperCase());

export function prizeOf(d: CertDetail): { award: Award; prize: string; place: string } | null {
  if (!isAward(d.award)) return null;
  const kind = d.presentation === "poster" ? "poster" : "oral";
  return { award: d.award, prize: titleCase(PRIZE_NAME[kind]), place: AWARD_LABEL[d.award].label };
}

/** How each committee team is printed. */
const COMMITTEE_TEAM: Record<string, { label: string; phrase: string; position?: string }> = {
  president: { label: "President", phrase: "as President", position: "President" },
  vice_president: { label: "Vice President", phrase: "as Vice President", position: "Vice President" },
  executive_committee: { label: "Executive committee", phrase: "as a member of the executive committee" },
  academic_team: { label: "Academic Team", phrase: "as a member of the Academic Team" },
  publicity_team: { label: "Publicity Team", phrase: "as a member of the Publicity Team" },
  finance_team: { label: "Finance Team", phrase: "as a member of the Finance Team" },
  logistics_team: { label: "Logistics Team", phrase: "as a member of the Logistics Team" },
  supporting_committee: { label: "Organising committee", phrase: "as a member of the supporting committee" },
};

/** What a certificate says. */
export function certificateWording(c: Pick<CertificateData, "kind" | "detail">, ed: CertEdition): CertWording {
  const conf = conferenceName(ed.year);
  const at = `${tidy(ed.venueName)}${ed.venueInstitution ? `, ${tidy(ed.venueInstitution)}` : ""}`;
  const on = `on ${formatCertDate(ed.date)}`;
  const d = c.detail ?? {};
  const title = cleanTitle(d.title);
  const pkind = d.presentation === "poster" ? "poster" : "oral";

  switch (c.kind) {
    case "presentation":
      return {
        kicker: pkind === "oral" ? "Oral presenter" : "Poster presenter",
        of: "Presentation",
        sealLabel: "PRESENTER",
        body: [
          { text: `presented original research as ${pkind === "oral" ? "an" : "a"} ` },
          { text: PRESENTER[pkind], style: "bold" },
          { text: ` at the ${conf}, hosted at ${at}, ${on}${title ? ":" : "."}` },
        ],
        title,
        label: `Certificate of Presentation (${pkind})`,
        summary: pkind === "oral" ? "Oral presentation" : "Poster presentation",
      };
    case "award": {
      const p = prizeOf(d);
      const place = p?.place ?? "Prize";
      const prize = p?.prize ?? (pkind === "oral" ? "Best Oral Presentation" : "Best Poster");
      const lead: Run[] =
        p?.award === "highly_commended"
          ? [{ text: "was " }, { text: "Highly Commended", style: "bold" }, { text: " for the " }, { text: prize, style: "bold" }, { text: " prize" }]
          : [{ text: "was awarded " }, { text: place, style: "bold" }, { text: " of the " }, { text: prize, style: "bold" }, { text: " prize" }];
      return {
        kicker: p?.award === "highly_commended" ? "Highly commended" : place,
        of: "Achievement",
        sealLabel: (p?.award === "highly_commended" ? "HIGHLY COMMENDED" : place).toUpperCase(),
        body: [...lead, { text: ` at the ${conf}, hosted at ${at}, ${on}${title ? ", for:" : "."}` }],
        title,
        label: `${place}: ${prize}`,
        summary: `${place}, ${prize}`,
      };
    }
    case "judge":
      return {
        kicker: "Judge",
        of: "Appreciation",
        sealLabel: "JUDGE",
        body: [
          { text: "served as a " },
          { text: "judge", style: "bold" },
          { text: ` at the ${conf}, giving their time and expertise to assess original research presented by medical students and early\u2011career researchers, at ${at}, ${on}.` },
        ],
        title: null,
        label: "Certificate of Appreciation (judge)",
        summary: "Judge",
      };
    case "speaker":
      return d.keynote === false
        ? {
            kicker: "Invited speaker",
            of: "Appreciation",
            sealLabel: "SPEAKER",
            body: [{ text: "contributed as an invited " }, { text: "speaker", style: "bold" }, { text: ` at the ${conf}, hosted at ${at}, ${on}.` }],
            title: null,
            label: "Certificate of Appreciation (speaker)",
            summary: "Invited speaker",
          }
        : {
            kicker: "Keynote speaker",
            of: "Appreciation",
            sealLabel: "SPEAKER",
            body: [{ text: "delivered an invited " }, { text: "keynote address", style: "bold" }, { text: ` at the ${conf}, hosted at ${at}, ${on}${title ? ":" : "."}` }],
            title,
            label: "Certificate of Appreciation (keynote)",
            summary: "Keynote speaker",
          };
    case "workshop":
      return {
        kicker: "Workshop lead",
        of: "Appreciation",
        sealLabel: "WORKSHOP LEAD",
        body: title
          ? [{ text: "designed and led the workshop " }, { text: title, style: "bold" }, { text: ` at the ${conf}, hosted at ${at}, ${on}.` }]
          : [{ text: "designed and led a " }, { text: "workshop", style: "bold" }, { text: ` at the ${conf}, hosted at ${at}, ${on}.` }],
        title: null,
        label: "Certificate of Appreciation (workshop)",
        summary: title ? `Workshop lead: ${title}` : "Workshop lead",
      };
    case "committee": {
      const team = COMMITTEE_TEAM[d.team ?? ""] ?? COMMITTEE_TEAM.supporting_committee;
      const position = tidy(d.position) || team.position || null;
      return {
        kicker: position ?? team.label,
        of: "Appreciation",
        sealLabel: "ORGANISING COMMITTEE",
        body: position
          ? [
              { text: "served as " },
              { text: position, style: "bold" },
              { text: " on the organising committee of the " },
              { text: conf, style: "bold" },
              { text: `, and helped to bring it to life at ${at}, ${on}.` },
            ]
          : [
              { text: "served on the " },
              { text: "organising committee", style: "bold" },
              { text: ` of the ${conf}, ${team.phrase}, and helped to bring it to life at ${at}, ${on}.` },
            ],
        title: null,
        label: "Certificate of Appreciation (committee)",
        summary: position ? `${position}, organising committee` : `${team.label}, organising committee`,
      };
    }
    case "attendance":
    default:
      return {
        kicker: "Delegate",
        of: "Attendance",
        sealLabel: "DELEGATE",
        body: [
          { text: "attended the " },
          { text: conf, style: "bold" },
          ...(tidy(ed.theme) ? [{ text: ", " }, { text: tidy(ed.theme), style: "italic" as const }] : []),
          { text: `, hosted by the INSPIRE Society at ${at}, ${on}.` },
        ],
        title: null,
        label: "Certificate of Attendance",
        summary: "Attendance",
      };
  }
}

/** A short name for each kind, for filters and counts. */
export const CERT_KIND_LABEL: Record<CertKind, { one: string; many: string }> = {
  attendance: { one: "Attendance", many: "Attendance" },
  presentation: { one: "Presentation", many: "Presentations" },
  award: { one: "Prize", many: "Prizes" },
  judge: { one: "Judge", many: "Judges" },
  speaker: { one: "Speaker", many: "Speakers" },
  workshop: { one: "Workshop lead", many: "Workshop leads" },
  committee: { one: "Committee", many: "Committee" },
};

/** The file name a certificate downloads as. */
export function certificateFileName(c: Pick<CertificateData, "kind" | "name" | "serial" | "detail">, year: number) {
  const who = c.name
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^A-Za-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
  const what = { attendance: "Attendance", presentation: "Presentation", award: "Prize", judge: "Judge", speaker: "Speaker", workshop: "Workshop-Lead", committee: "Committee" }[c.kind];
  return `INSPIRE-${year}-Certificate-${what}-${who || "Certificate"}.pdf`;
}

/** A LinkedIn "Add licence or certification" link, filled in. */
export function linkedInUrl(c: Pick<CertificateData, "serial">, label: string, issued: { year: number; month: number }, verifyUrl: string) {
  const q = new URLSearchParams({
    startTask: "CERTIFICATION_NAME",
    name: label,
    organizationName: "INSPIRE Lincoln",
    issueYear: String(issued.year),
    issueMonth: String(issued.month),
    certUrl: verifyUrl,
    ...(c.serial ? { certId: c.serial } : {}),
  });
  return `https://www.linkedin.com/profile/add?${q.toString()}`;
}
