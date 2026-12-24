import type { AccountType } from "@/lib/types";
import { COMMITTEE_TYPES, GUEST_TYPES } from "@/lib/accounts";
import { nameKey, SPEAKER_ROLE_ONE, type SpeakerRoles } from "@/lib/speaker-roles";
import { PROFESSIONAL_TITLES } from "@/content/professional-titles";

const TITLE = /^(dr|prof|professor|mr|mrs|ms|miss|mx|sir)\.?\s/i;

/**
 * A professional's name with their title: the Speakers page's own if it has
 * one, otherwise the booklet's. Left as it is when neither has one.
 */
export function withTitle(name: string, speakerName?: string | null): string {
  if (TITLE.test(name.trim())) return name.trim();
  if (speakerName && TITLE.test(speakerName.trim())) return speakerName.trim();
  const t = PROFESSIONAL_TITLES[nameKey(name)];
  return t ? `${t} ${name.trim()}` : name.trim();
}

/** The parts of a network entry this needs. Matches `Delegate` in the network directory. */
export type NetworkPerson = {
  id: string;
  full_name: string;
  institution: string | null;
  year_of_study: string | null;
  account_type: AccountType;
  committee_position: string | null;
  bio: string | null;
  linkedin_url: string | null;
  email: string | null;
  avatar_path?: string | null;
  avatar_url?: string | null;
  instagram?: string | null;
  roles?: AccountType[];
  joined: boolean;
  /** Professionals: their job title, from the Speakers page. */
  position?: string | null;
  /** Professionals: what they did on the day, e.g. "Keynote speaker · Workshop lead". */
  pro_label?: string | null;
  /** Professionals on the Speakers page: their page there. */
  speaker_slug?: string | null;
};

/** A published entry on the Speakers page. */
export type SpeakerEntry = {
  id: string;
  slug: string;
  fullName: string;
  credentials: string | null;
  position: string | null;
  institution: string | null;
  bio: string | null;
  portraitUrl: string | null;
  /** The account linked to this speaker, if any. */
  profileId: string | null;
};

const rolesOf = (p: NetworkPerson) => (p.roles?.length ? p.roles : [p.account_type]);

/** A speaker, workshop lead or judge who isn't on the committee. The committee keeps its own section. */
export function isProfessional(p: Pick<NetworkPerson, "roles" | "account_type">) {
  const roles = p.roles?.length ? p.roles : [p.account_type];
  return roles.some((r) => GUEST_TYPES.includes(r)) && !roles.some((r) => COMMITTEE_TYPES.includes(r));
}

function labelFor(roles: SpeakerRoles | undefined, judge: boolean) {
  const parts = (roles?.roles ?? []).map((r) => SPEAKER_ROLE_ONE[r]);
  if (judge) parts.push("Judge");
  return parts.length ? parts.join(" · ") : null;
}

/**
 * Puts every professional on the network: the speakers, workshop leads and
 * supporting staff from the Speakers page, and the judges.
 *
 * Someone with an account is already listed; their Speakers page entry fills
 * in their job title, photo and bio where their own card has none. Everyone
 * on the Speakers page without an account is added as a card made from that
 * page (the same details anyone can already read there), with no email and
 * no Message button, since there's no account to message.
 */
export function withProfessionals(people: NetworkPerson[], speakers: SpeakerEntry[], roles: Map<string, SpeakerRoles>): NetworkPerson[] {
  const byId = new Map(people.map((p) => [p.id, p]));
  // Accounts by name, to match speakers who were never linked to theirs. Anyone already
  // listed (a committee member on the Speakers page, say) isn't added a second time.
  const byName = new Map<string, NetworkPerson>();
  for (const p of people) if (p.joined) byName.set(nameKey(p.full_name), p);

  const added: NetworkPerson[] = [];
  const used = new Set<string>();
  for (const s of speakers) {
    const r = roles.get(s.id);
    const match = (s.profileId && byId.get(s.profileId)) || byName.get(nameKey(s.fullName));
    if (match && !isProfessional(match)) continue;
    if (match && !used.has(match.id)) {
      used.add(match.id);
      match.position ??= s.position;
      match.institution ||= s.institution;
      match.bio ||= s.bio;
      match.speaker_slug = s.slug;
      match.full_name = withTitle(match.full_name, s.fullName);
      if (!match.avatar_url && !match.avatar_path) match.avatar_url = s.portraitUrl;
      match.pro_label = labelFor(r, rolesOf(match).includes("judge"));
      continue;
    }
    if (match) continue;
    added.push({
      id: `speaker:${s.slug}`,
      full_name: withTitle(s.fullName),
      institution: s.institution,
      year_of_study: null,
      account_type: "speaker",
      committee_position: null,
      bio: s.bio,
      linkedin_url: null,
      email: null,
      avatar_path: null,
      avatar_url: s.portraitUrl,
      instagram: null,
      roles: ["speaker"],
      joined: false,
      position: s.position,
      pro_label: labelFor(r, false),
      speaker_slug: s.slug,
    });
  }

  // Judges and speakers with an account but no Speakers page entry still get a label.
  for (const p of people) {
    if (!isProfessional(p)) continue;
    p.full_name = withTitle(p.full_name);
    if (p.pro_label) continue;
    const judge = rolesOf(p).includes("judge");
    p.pro_label = [rolesOf(p).includes("speaker") ? "Speaker" : null, judge ? "Judge" : null].filter(Boolean).join(" · ");
  }

  // Sorted by name, titles aside, so the doctors and professors aren't bunched together.
  return [...people, ...added].sort((a, b) => nameKey(a.full_name).localeCompare(nameKey(b.full_name)));
}
