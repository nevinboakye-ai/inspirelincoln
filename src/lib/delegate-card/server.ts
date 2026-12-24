import "server-only";
import QRCode from "qrcode";
import { getCurrentUser } from "@/lib/auth";
import { signAvatar } from "@/lib/avatar";
import { ACCOUNT_TYPE_LABEL, EXEC_TYPES, rolesOf } from "@/lib/accounts";
import { PRESENTING, cardPath, formatCode, sortedRoles } from "@/lib/card";
import { getConferenceBundle } from "@/lib/data/content";
import type { LanyardTone } from "@/lib/lanyard-tone";
import { SITE_URL } from "@/lib/site";
import { getSwitches } from "@/lib/switches";
import { formatEventDate } from "@/lib/time";
import { getLogoMap } from "@/lib/university-logos-server";
import { uniKey } from "@/lib/university-logos";
import type { AccountType } from "@/lib/types";

type Current = NonNullable<Awaited<ReturnType<typeof getCurrentUser>>>;

const TONE: Partial<Record<AccountType, LanyardTone>> = { delegate: "delegate", poster_presenter: "poster", oral_presenter: "oral", oral_waitlist: "waitlist", speaker: "guest", judge: "guest" };

/**
 * Every role for the lanyard, most senior first. Presenters and the oral
 * waiting list don't also show "Delegate". With a single committee role,
 * their committee position (for example "Head of Logistics") reads better
 * than the team name.
 */
export function lanyardRoles(p: { accountType: AccountType; extraTypes: AccountType[]; committeePosition: string | null }) {
  const all = rolesOf(p.accountType, p.extraTypes);
  const presenting = all.some((t) => PRESENTING.has(t));
  const roles = sortedRoles(all).filter((t) => !(t === "delegate" && presenting));
  const committee = roles.filter((t) => !TONE[t]);
  return roles.map((t) => ({
    label: !TONE[t] && committee.length === 1 && p.committeePosition ? p.committeePosition : ACCOUNT_TYPE_LABEL[t],
    tone: TONE[t] ?? ((EXEC_TYPES.includes(t) ? "executive" : "committee") as LanyardTone),
  }));
}

/** The card's QR code: a private link to their card, which the check-in desk also scans. */
export const cardQrText = (code: string) => `${SITE_URL}${cardPath(code)}`;

/** Someone's Delegate Card, as printed on the lanyard. */
export interface DelegateCard {
  year: number;
  theme: string;
  name: string;
  detail: string | null;
  roles: { label: string; tone: LanyardTone }[];
  dateLabel: string;
  venue: string;
  /** The card code, unspaced. */
  code: string;
  /** The code spaced out for reading. */
  reference: string;
  checkedIn: boolean;
  shared: boolean;
  /** Storage path of their photo, if any. */
  avatarPath: string | null;
  /** Their university's logo, a site path or a full link. */
  uniLogo: string | null;
}

/**
 * The signed-in person's Delegate Card, or null if they never had one: it
 * comes with a confirmed place, once the committee has switched cards on.
 * The card stays theirs after the day, as a keepsake beside the certificate.
 */
export async function getMyDelegateCard({ db, user, profile }: Pick<Current, "db" | "user" | "profile">): Promise<DelegateCard | null> {
  if (profile.accountStatus !== "approved" || !profile.cardCode) return null;
  const [switches, { edition }] = await Promise.all([getSwitches(), getConferenceBundle()]);
  if (!switches.delegate_card && !profile.access.owner) return null;
  const [{ data: reg }, logos] = await Promise.all([
    db.from("registrations").select("checked_in_at").eq("user_id", user.id).eq("edition_id", edition.id).maybeSingle(),
    profile.institution ? getLogoMap() : Promise.resolve(null),
  ]);
  return {
    year: edition.year,
    theme: edition.theme,
    name: profile.fullName ?? profile.email,
    detail: [profile.institution, profile.yearOfStudy].filter(Boolean).join(" · ") || null,
    roles: lanyardRoles(profile),
    dateLabel: formatEventDate(edition.date, { weekday: "short", month: "short" }),
    venue: edition.venueName,
    code: profile.cardCode,
    reference: formatCode(profile.cardCode),
    checkedIn: Boolean(reg?.checked_in_at),
    shared: profile.cardShared,
    avatarPath: profile.avatarPath,
    uniLogo: profile.institution && logos ? (logos[uniKey(profile.institution)] ?? null) : null,
  };
}

/** What the interactive card in the browser needs: the QR as SVG and a short-lived photo link. */
export async function delegateCardForScreen(db: Current["db"], card: DelegateCard) {
  const [qr, photo] = await Promise.all([
    QRCode.toString(cardQrText(card.code), { errorCorrectionLevel: "M", type: "svg", margin: 1, color: { dark: "#0c182c", light: "#ffffff" } }),
    signAvatar(db, card.avatarPath),
  ]);
  return { qr, photo };
}
