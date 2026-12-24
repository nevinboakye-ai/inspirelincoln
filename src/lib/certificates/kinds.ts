/**
 * Certificates: what each kind is called and what it says. Shared by the
 * certificate itself, My Hub, the committee dashboard, the verify page and
 * the "your certificate is ready" email, so they always agree.
 *
 * Who gets which certificate is decided in the database
 * (supabase/migrations/20261231000000_certificates.sql, then
 * 20261231100000_certificates_one_per_person.sql): one certificate per
 * person, naming every part they played.
 */
import { AWARD_LABEL, PRIZE_NAME, isAward, type Award } from "@/lib/awards";

export const CERT_KINDS = ["attendance", "presentation", "award", "judge", "speaker", "workshop", "committee"] as const;
export type CertKind = (typeof CERT_KINDS)[number];
export const isCertKind = (v: unknown): v is CertKind => typeof v === "string" && (CERT_KINDS as readonly string[]).includes(v);

/** The order roles are named in: a prize, then committee positions, then the rest, with their research last so its title follows. */
export const CERT_ORDER: CertKind[] = ["award", "committee", "speaker", "workshop", "judge", "presentation", "attendance"];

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
  /**
   * Special recognition, written by the committee for someone whose part
   * went beyond the usual wording. Carried on the first part. The sentence
   * the certificate says, with **bold** where wanted.
   */
  recognition?: string | null;
  /** And the paragraph their email opens with (never shown publicly). */
  recognitionEmail?: string | null;
}

/** One part someone played on the day. */
export interface CertPart {
  kind: CertKind;
  /** Which one: 'oral' or 'poster' for presentations and prizes, the workshop's id for workshops. */
  ref: string;
  detail: CertDetail;
}

/** One person's certificate, naming every part they played. */
export interface CertificateData {
  /** 'u:<account id>', or 'n:<name>' for someone known only from the website. */
  holder: string;
  /** The part it leads with (and the code in its number). */
  kind: CertKind;
  parts: CertPart[];
  /** Committee positions to print, e.g. ["Vice President", "Academic Lead"]. */
  positions: string[];
  name: string;
  serial: string | null;
  issuedAt: string | null;
}

/** What the wording needs. */
export type CertContent = Pick<CertificateData, "parts" | "positions">;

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
  of: "Attendance" | "Presentation" | "Achievement" | "Appreciation" | "Recognition";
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
  /** Each part they played, e.g. ["Treasurer", "Poster presenter"]. */
  roles: string[];
}

export function conferenceName(year: number) {
  return `INSPIRE Lincoln ${year} National Medical Research Conference`;
}

export function formatCertDate(iso: string) {
  const d = new Date(`${iso}T12:00:00Z`);
  return new Intl.DateTimeFormat("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).format(d).replace(",", "");
}

const tidy = (s: string | null | undefined) => (s ?? "").replace(/\s+/g, " ").trim();

/** Strips quotes and a final full stop people sometimes type round titles, and drops placeholders such as "Keynote 1" or "TBC". */
export function cleanTitle(s: string | null | undefined): string | null {
  const t = tidy(s).replace(/^["'“‘]+|["'”’]+$/g, "").replace(/\.$/, "").trim();
  if (/^(keynote|keynote speaker|speaker|talk|session|tbc|tba|to be confirmed|to be announced)\s*[0-9]*$/i.test(t)) return null;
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
const COMMITTEE_TEAM: Record<string, { label: string; phrase: string }> = {
  president: { label: "President", phrase: "as President" },
  vice_president: { label: "Vice President", phrase: "as Vice President" },
  executive_committee: { label: "Executive committee", phrase: "as a member of the executive committee" },
  academic_team: { label: "Academic Team", phrase: "as a member of the Academic Team" },
  publicity_team: { label: "Publicity Team", phrase: "as a member of the Publicity Team" },
  finance_team: { label: "Finance Team", phrase: "as a member of the Finance Team" },
  logistics_team: { label: "Logistics Team", phrase: "as a member of the Logistics Team" },
  supporting_committee: { label: "Supporting committee", phrase: "" },
};

/** The supporting committee's teams, by name. */
const SUPPORT_TEAM: Record<string, string> = { academic_team: "Academic Team", publicity_team: "Publicity Team", finance_team: "Finance Team", logistics_team: "Logistics Team" };
/** The team a supporting committee member was in, or null if none is recorded. */
export const supportTeamOf = (d: CertDetail | undefined) => SUPPORT_TEAM[d?.team ?? ""] ?? null;

/** The executive runs the organising committee; every other team is the supporting committee. */
const EXEC_TEAMS = new Set(["president", "vice_president", "executive_committee"]);
export const isExecCommittee = (d: CertDetail | undefined) => EXEC_TEAMS.has(d?.team ?? "");

/** The word that names each supporting team inside a position, e.g. "Publicity Lead". */
const TEAM_WORD: Record<string, string> = { academic_team: "academic", publicity_team: "publicity", finance_team: "finance", logistics_team: "logistics" };
/** Words that only say someone was on a committee or team, not what they did there. */
const MEMBERSHIP = new Set(["a", "an", "the", "of", "in", "on", "member", "members", "team", "teams", "committee", "supporting", "support", "organising", "organizing", "executive", "inspire", ...Object.values(TEAM_WORD)]);
const words = (s: string) => s.toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "").split(/[^a-z0-9]+/).filter(Boolean);

/**
 * A committee member's positions and the supporting team still to name, so
 * nothing is said twice: a position that only restates membership ("Publicity
 * Team", "Supporting Committee Member") is dropped, repeats are dropped, and
 * the team is left out when a position already names it ("Publicity Lead").
 */
export function committeeRole(d: CertDetail | undefined, positions: string[]): { positions: string[]; team: string | null } {
  const seen = new Set<string>();
  const kept = positions.map(tidy).filter((x) => {
    const w = words(x);
    const key = w.join(" ");
    if (!key || w.every((t) => MEMBERSHIP.has(t)) || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  const word = TEAM_WORD[d?.team ?? ""];
  const team = isExecCommittee(d) ? null : supportTeamOf(d);
  return { positions: kept, team: team && word && kept.some((x) => words(x).includes(word)) ? null : team };
}

const b = (text: string): Run => ({ text, style: "bold" });

/** "A", "A and B", "A, B and C", for runs. */
function joinRuns(items: Run[][]): Run[] {
  const out: Run[] = [];
  items.forEach((it, i) => {
    if (i > 0) out.push({ text: i === items.length - 1 ? " and " : ", " });
    out.push(...it);
  });
  return out;
}
const joinText = (items: string[]) => (items.length < 2 ? (items[0] ?? "") : `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}`);

/** The parts worth printing, most distinctive first: no "delegate" beside a bigger role, no talk twice when it won a prize. */
export function printedParts(parts: CertPart[]): CertPart[] {
  const sorted = [...parts].sort((x, y) => CERT_ORDER.indexOf(x.kind) - CERT_ORDER.indexOf(y.kind));
  const awards = new Set(sorted.filter((p) => p.kind === "award").map((p) => p.ref));
  const out = sorted.filter((p) => !(p.kind === "presentation" && awards.has(p.ref)));
  return out.some((p) => p.kind !== "attendance") ? out.filter((p) => p.kind !== "attendance") : out.slice(0, 1);
}

/** A short name for one part, for the line above the title and for lists. */
export function partLabel(p: CertPart, positions: string[]): string[] {
  const d = p.detail ?? {};
  switch (p.kind) {
    case "committee": {
      const role = committeeRole(d, positions);
      // The heading just says Supporting Committee; their team is named in the sentence below.
      if (!isExecCommittee(d)) return [...role.positions, "Supporting Committee"];
      return role.positions.length ? role.positions : [tidy(d.position) || (COMMITTEE_TEAM[d.team ?? ""] ?? COMMITTEE_TEAM.supporting_committee).label];
    }
    case "award": {
      const prize = prizeOf(d);
      return [prize?.award === "highly_commended" ? "Highly commended" : prize?.award === "runner_up" ? "Runner-up" : "Prize winner"];
    }
    case "presentation":
      return [d.presentation === "poster" ? "Poster presenter" : "Oral presenter"];
    case "speaker":
      return [d.keynote === false ? "Invited speaker" : "Keynote speaker"];
    case "workshop":
      return ["Workshop lead"];
    case "judge":
      return ["Judge"];
    default:
      return ["Delegate"];
  }
}

/** Who signs certificates, in order along the row. */
export const SIGNATORIES = ["Prof Danny McLaughlin", "Nadhisha Kesavan", "Nevin Essel Boakye"] as const;

/** First and last name, without a title or accents, to tell whether two names are the same person. */
const nameKey = (n: string) => {
  const w = n
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z\s'-]/g, " ")
    .split(/\s+/)
    .filter((x) => x && !/^(prof|professor|dr|mr|mrs|ms|miss|mx)$/.test(x));
  return w.length ? `${w[0]} ${w[w.length - 1]}` : "";
};

/** Nobody signs their own certificate: the signatories, less the holder if they're one of them. */
export const signatoriesFor = (holder: string | null | undefined) => SIGNATORIES.filter((s) => !holder || nameKey(s) !== nameKey(holder));

/** Special recognition text for a certificate, if the committee wrote one. */
export const recognitionOf = (parts: CertPart[] | undefined) => ({
  text: tidy(parts?.find((p) => p.detail?.recognition)?.detail.recognition) || null,
  email: (parts?.find((p) => p.detail?.recognitionEmail)?.detail.recognitionEmail ?? "").trim() || null,
});

/** "Some **bold** words" as runs. */
const marked = (t: string): Run[] =>
  t
    .split(/\*\*/)
    .map((text, i) => (i % 2 ? b(text) : { text }))
    .filter((r) => r.text);

/** One clause for each part they played: "served as a judge", "delivered an invited keynote address". */
function roleClauses(parts: CertPart[], positions: string[], brief = false): Run[][] {
  const single = parts.length === 1 && !brief;
  const clauses: Run[][] = [];
  const workshops = parts.filter((p) => p.kind === "workshop");
  let doneWorkshops = false;
  for (const p of parts) {
    const d = p.detail ?? {};
    switch (p.kind) {
      case "committee": {
        // "served on the Supporting Committee as a member of the Academic Team",
        // or "served as Academic Lead in the Academic Team of the Supporting Committee".
        const role = committeeRole(d, positions);
        if (!isExecCommittee(d)) {
          const team = role.team;
          clauses.push(
            role.positions.length
              ? [{ text: "served as " }, ...joinRuns(role.positions.map((x) => [b(x)])), ...(team ? [{ text: " in the " }, b(team), { text: " of the " }] : [{ text: " on the " }]), b("Supporting Committee")]
              : [{ text: "served on the " }, b("Supporting Committee"), ...(team ? [{ text: " as a member of the " }, b(team)] : [])],
          );
          break;
        }
        clauses.push(
          role.positions.length
            ? [{ text: "served as " }, ...joinRuns(role.positions.map((x) => [b(x)])), { text: ` on the ${isExecCommittee(d) ? "organising" : "supporting"} committee` }]
            : [
                { text: "served on the " },
                b(isExecCommittee(d) ? "organising committee" : "supporting committee"),
                ...((COMMITTEE_TEAM[d.team ?? ""] ?? COMMITTEE_TEAM.supporting_committee).phrase ? [{ text: ` ${(COMMITTEE_TEAM[d.team ?? ""] ?? COMMITTEE_TEAM.supporting_committee).phrase}` }] : []),
              ],
        );
        break;
      }
      case "award": {
        const prize = prizeOf(d);
        const name = prize?.prize ?? (d.presentation === "poster" ? "Best Poster" : "Best Oral Presentation");
        clauses.push(
          prize?.award === "winner" || !prize
            ? [{ text: "won the " }, b(name), { text: " prize" }]
            : [{ text: "was " }, b(prize.award === "highly_commended" ? "Highly Commended" : "Runner-up"), { text: " for the " }, b(name), { text: " prize" }],
        );
        break;
      }
      case "presentation":
        clauses.push([{ text: `presented original research as ${d.presentation === "poster" ? "a" : "an"} ` }, b(PRESENTER[d.presentation === "poster" ? "poster" : "oral"])]);
        break;
      case "speaker":
        clauses.push(d.keynote === false ? [{ text: "contributed as an invited " }, b("speaker")] : [{ text: "delivered an invited " }, b("keynote address")]);
        break;
      case "workshop": {
        if (doneWorkshops) break;
        doneWorkshops = true;
        const titles = workshops.map((w) => cleanTitle(w.detail?.title)).filter((t): t is string => Boolean(t));
        clauses.push(
          titles.length
            ? [{ text: `designed and led the workshop${titles.length > 1 ? "s" : ""} ` }, ...joinRuns(titles.map((t) => [b(t)]))]
            : [{ text: "designed and led a " }, b("workshop")],
        );
        break;
      }
      case "judge":
        clauses.push(
          single
            ? [{ text: "served as a " }, b("judge"), { text: ", giving their time and expertise to assess original research presented by medical students and early\u2011career researchers" }]
            : [{ text: "served as a " }, b("judge") ],
        );
        break;
    }
  }
  return clauses;
}

/** What a certificate says: every part they played, in one sentence. */
export function certificateWording(c: CertContent, ed: CertEdition): CertWording {
  const conf = conferenceName(ed.year);
  const at = `${tidy(ed.venueName)}${ed.venueInstitution ? `, ${tidy(ed.venueInstitution)}` : ""}`;
  const on = `on ${formatCertDate(ed.date)}`;

  // Special recognition: the committee's own sentence, then where and when.
  const rec = recognitionOf(c.parts);
  if (rec.text) {
    // Anything else they did on the day (judging, a keynote) follows it, so no role goes unrecognised.
    const others = printedParts(c.parts ?? []).filter((p) => p.kind !== "committee" && p.kind !== "attendance");
    const also = others.length ? roleClauses(others, [], true) : [];
    const sentence = rec.text.replace(/[.!]+$/, "");
    const roles = ["Special recognition", ...new Set(others.flatMap((p) => partLabel(p, [])))];
    return {
      kicker: "Special Recognition",
      of: "Recognition",
      sealLabel: "SPECIAL RECOGNITION",
      body: [...marked(sentence), ...(also.length ? [{ text: ", and " }, ...joinRuns(also)] : []), { text: `. Hosted at ${at}, ${on}.` }],
      title: null,
      label: "Certificate of Recognition",
      summary: joinText(roles),
      roles,
    };
  }
  const parts = printedParts(c.parts ?? []);
  const positions = (c.positions ?? []).map(tidy).filter(Boolean);
  const roles = [...new Set(parts.flatMap((p) => partLabel(p, positions)))];
  const kicker = roles.join(" · ") || "Delegate";
  const has = (k: CertKind) => parts.some((p) => p.kind === k);
  // A prize first; then the organising committee, recognised for the role
  // they held; then guests thanked for their time and expertise.
  const of: CertWording["of"] = has("award") ? "Achievement" : has("committee") ? "Recognition" : parts.some((p) => ["speaker", "workshop", "judge", "committee"].includes(p.kind)) ? "Appreciation" : has("presentation") ? "Presentation" : "Attendance";
  const label = `Certificate of ${of}`;
  const sealLabel = (roles[0] ?? "Delegate").toUpperCase();

  // A delegate: the conference, its theme and where it was held.
  if (!parts.length || (parts.length === 1 && parts[0].kind === "attendance")) {
    return {
      kicker: "Delegate",
      of: "Attendance",
      sealLabel: "DELEGATE",
      body: [
        { text: "attended the " },
        b(conf),
        ...(tidy(ed.theme) ? [{ text: ", " }, { text: tidy(ed.theme), style: "italic" as const }] : []),
        { text: `, hosted by the INSPIRE Society at ${at}, ${on}.` },
      ],
      title: null,
      label: "Certificate of Attendance",
      summary: "Delegate",
      roles: ["Delegate"],
    };
  }

  const clauses = roleClauses(parts, positions);

  // The title of what they presented: their talk or poster, or their keynote.
  const shown = parts.find((p) => (p.kind === "award" || p.kind === "presentation") && cleanTitle(p.detail?.title)) ?? parts.find((p) => p.kind === "speaker" && p.detail?.keynote !== false && cleanTitle(p.detail?.title));
  const title = shown ? cleanTitle(shown.detail.title) : null;

  return {
    kicker,
    of,
    sealLabel,
    body: [...joinRuns(clauses), { text: ` at the ${conf}, hosted at ${at}, ${on}${title ? ":" : "."}` }],
    title,
    label,
    summary: joinText(roles),
    roles,
  };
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
export function certificateFileName(c: Pick<CertificateData, "name">, year: number) {
  const who = c.name
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^A-Za-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
  return `INSPIRE-${year}-Certificate${who ? `-${who}` : ""}.pdf`;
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
