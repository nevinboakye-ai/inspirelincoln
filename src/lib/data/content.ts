import "server-only";
import { cache } from "react";
import { createPublicClient } from "@/lib/supabase/server";
import * as seed from "@/content/seed";
import { signAvatars } from "@/lib/avatar";
import { isAward } from "@/lib/awards";
import { previewKind } from "@/lib/judging";
import { teamLabel } from "@/lib/committee";
import { withLeads } from "@/lib/workshops/leads";
import { COMMITTEE_EXTRAS } from "@/content/committee-extras";
import type {
  AbstractConfig,
  Announcement,
  CommitteeMember,
  Edition,
  Faq,
  GalleryAsset,
  MapPlace,
  MapPlaceKind,
  StudentPresenter,
  Presentation,
  Opportunity,
  Partner,
  Resource,
  Room,
  Session,
  ShowcaseItem,
  Speaker,
  Sponsor,
  TimelineEvent,
  Workshop,
} from "@/lib/types";

/**
 * Public content repository. Reads published content from Supabase with the
 * anonymous key (RLS applies) and falls back to the bundled seed content when
 * Supabase is not configured. Pages using these functions are statically
 * generated and revalidated (see `revalidate` exports on each page).
 */

type Row = Record<string, unknown>;
const str = (v: unknown) => (v == null ? null : String(v));
/** Like str, but an empty or blank value is null. */
const filled = (v: unknown) => (v == null || !String(v).trim() ? null : String(v));
const arr = (v: unknown) => (Array.isArray(v) ? (v as string[]) : []);

function logError(scope: string, error: unknown) {
  console.error(`[content] ${scope}:`, error);
}

const defaultAbstractConfig = seed.seedEdition.abstractConfig;

export function mapEdition(r: Row): Edition {
  const cfg = (r.abstract_config ?? {}) as Partial<AbstractConfig>;
  return {
    id: String(r.id),
    year: Number(r.year),
    slug: String(r.slug),
    name: String(r.name),
    theme: String(r.theme),
    themeStatement: String(r.theme_statement ?? ""),
    date: String(r.event_date),
    startTime: r.start_time ? String(r.start_time).slice(0, 5) : null,
    endTime: r.end_time ? String(r.end_time).slice(0, 5) : null,
    timezone: String(r.timezone ?? "Europe/London"),
    venueName: String(r.venue_name),
    venueInstitution: String(r.venue_institution ?? ""),
    venueAddress: String(r.venue_address ?? ""),
    venueNotes: str(r.venue_notes),
    expectedAttendance: r.expected_attendance == null ? null : Number(r.expected_attendance),
    status: (r.status as Edition["status"]) ?? null,
    registrationUrl: str(r.registration_url),
    registrationNote: str(r.registration_note),
    eventDayMode: Boolean(r.event_day_mode),
    postEventMode: Boolean(r.post_event_mode),
    isCurrent: Boolean(r.is_current),
    highlights: str(r.highlights),
    hostInstitution: str(r.host_institution),
    posterDeadline: str(r.poster_deadline),
    posterRequirements: arr(r.poster_requirements),
    abstractConfig: { ...defaultAbstractConfig, ...cfg },
  };
}

function mapSession(r: Row): Session {
  const speakers = (r.session_speakers as { speaker_id: string }[] | undefined) ?? [];
  return {
    id: String(r.id),
    slug: String(r.slug),
    title: String(r.title),
    category: r.category as Session["category"],
    startsAt: str(r.starts_at),
    endsAt: str(r.ends_at),
    roomId: str(r.room_id),
    description: String(r.description ?? ""),
    objectives: arr(r.objectives),
    capacity: r.capacity == null ? null : Number(r.capacity),
    workshopId: str(r.workshop_id),
    speakerIds: speakers.map((s) => s.speaker_id),
    isProvisional: Boolean(r.is_provisional),
    sort: Number(r.sort ?? 0),
  };
}

export function mapSpeaker(r: Row): Speaker {
  return {
    id: String(r.id),
    slug: String(r.slug),
    fullName: String(r.full_name),
    credentials: str(r.credentials),
    position: str(r.position),
    institution: str(r.institution),
    specialty: str(r.specialty),
    sessionType: (r.session_type as Speaker["sessionType"]) ?? null,
    bio: str(r.bio),
    researchInterests: arr(r.research_interests),
    portraitUrl: str(r.portrait_url),
    links: Array.isArray(r.links) ? (r.links as Speaker["links"]) : [],
  };
}

function mapWorkshop(r: Row): Workshop {
  return {
    id: String(r.id),
    slug: String(r.slug),
    number: Number(r.number),
    title: String(r.title),
    strapline: String(r.strapline ?? ""),
    summary: String(r.summary ?? ""),
    description: String(r.description ?? ""),
    topics: arr(r.topics),
    outcomes: arr(r.outcomes),
    audience: String(r.audience ?? ""),
    facilitator: str(r.facilitator),
    facilitatorBio: str(r.facilitator_bio),
    capacity: r.capacity == null ? null : Number(r.capacity),
    bookingEnabled: Boolean(r.booking_enabled),
    accent: (r.accent as Workshop["accent"]) ?? "electric",
    motif: (r.motif as Workshop["motif"]) ?? "pulse",
    notes: str(r.notes),
    room: str(r.room),
  };
}

export const getEdition = cache(async (): Promise<Edition> => {
  const db = createPublicClient();
  if (!db) return seed.seedEdition;
  const { data, error } = await db.from("editions").select("*").eq("is_current", true).maybeSingle();
  if (error) logError("edition", error);
  return data ? mapEdition(data) : seed.seedEdition;
});

export const getArchiveEditions = cache(async (): Promise<Edition[]> => {
  const db = createPublicClient();
  if (!db) return [seed.seedEdition];
  const { data, error } = await db.from("editions").select("*").order("year", { ascending: false });
  if (error) logError("archive", error);
  return (data ?? []).map(mapEdition);
});

export const getRooms = cache(async (): Promise<Room[]> => {
  const db = createPublicClient();
  if (!db) return seed.seedRooms;
  const edition = await getEdition();
  const { data, error } = await db.from("rooms").select("*").eq("edition_id", edition.id).order("sort");
  if (error) logError("rooms", error);
  return (data ?? []).map((r) => ({
    id: String(r.id),
    name: String(r.name),
    building: str(r.building),
    floor: str(r.floor),
    directions: str(r.directions),
    capacity: r.capacity == null ? null : Number(r.capacity),
  }));
});

export const getSessions = cache(async (): Promise<Session[]> => {
  const db = createPublicClient();
  if (!db) return seed.seedSessions;
  const edition = await getEdition();
  const { data, error } = await db
    .from("sessions")
    .select("*, session_speakers(speaker_id)")
    .eq("edition_id", edition.id)
    .eq("published", true)
    .order("starts_at", { ascending: true, nullsFirst: false })
    .order("sort");
  if (error) logError("sessions", error);
  return (data ?? []).map(mapSession);
});

export const getSpeakers = cache(async (): Promise<Speaker[]> => {
  const db = createPublicClient();
  if (!db) return seed.seedSpeakers;
  const { data, error } = await db.from("speakers").select("*").eq("published", true).order("sort").order("full_name");
  if (error) logError("speakers", error);
  return (data ?? []).map(mapSpeaker);
});

type PresenterRow = {
  id: string;
  kind?: "oral" | "poster";
  full_name: string;
  institution: string | null;
  year_of_study: string | null;
  presentation_title: string | null;
  bio: string | null;
  avatar_path: string | null;
  room_name: string | null;
  talk: number | null;
  /** Missing until the no-shows and winners SQL is run. */
  award?: string | null;
  citation?: string | null;
};

/**
 * Accepted oral and poster presenters for the public Presenters page: orals
 * in running order, then posters by name. The database decides who is shown
 * (accepted, not hidden by themselves, the committee (didn't present) or the
 * site owner's switch) and only
 * lets visitors open those people's photos, through links that last an hour.
 */
export const getStudentPresenters = cache(async (): Promise<StudentPresenter[]> => {
  const db = createPublicClient();
  if (!db) return seed.seedStudentPresenters;
  let { data, error } = await db.rpc("public_student_presenters");
  // Before the poster setup SQL is run, fall back to the oral presenters only.
  if (error?.code === "PGRST202") ({ data, error } = await db.rpc("public_oral_presenters"));
  if (error) {
    if (error.code !== "PGRST202") logError("presenters", error);
    return [];
  }
  const rows = (data ?? []) as PresenterRow[];
  const photos = await signAvatars(db, rows.map((r) => r.avatar_path));
  return rows.map((r) => ({
    id: String(r.id),
    kind: r.kind ?? "oral",
    fullName: r.full_name,
    institution: r.institution,
    yearOfStudy: r.year_of_study,
    presentationTitle: r.presentation_title,
    bio: r.bio,
    photoUrl: r.avatar_path ? (photos.get(r.avatar_path) ?? null) : null,
    roomName: r.room_name,
    talk: r.talk,
    award: isAward(r.award) ? r.award : null,
    citation: r.citation?.trim() || null,
  }));
});

type PresentationRow = {
  presenter_id: string;
  kind: "oral" | "poster";
  full_name: string;
  institution: string | null;
  year_of_study: string | null;
  title: string | null;
  bio: string | null;
  avatar_path: string | null;
  room_name: string | null;
  talk: number | null;
  award: string | null;
  citation: string | null;
  file_name: string;
  file_type: string;
  file_size: number;
  submitted_at: string | null;
};

/**
 * The slides and posters readable on the public Presenters page, in its
 * Presenters page's order (talks in running order, then posters by name).
 * The database decides what is shown: only presenters on the Presenters
 * page, minus anyone who took their work off in My Hub, and nothing at all
 * until the site owner switches the section on. Empty before the setup SQL.
 */
export const getPresentations = cache(async (): Promise<Presentation[]> => {
  const db = createPublicClient();
  if (!db) return seed.seedPresentations;
  const { data, error } = await db.rpc("public_presentations");
  if (error) {
    if (error.code !== "PGRST202") logError("presentations", error);
    return [];
  }
  const rows = (data ?? []) as PresentationRow[];
  const photos = await signAvatars(db, rows.map((r) => r.avatar_path));
  const out: Presentation[] = [];
  for (const r of rows) {
    const view = previewKind(r.file_type ?? "", r.file_name ?? "");
    if (!view) continue;
    out.push({
      key: `${r.kind}-${r.presenter_id}`,
      kind: r.kind === "poster" ? "poster" : "oral",
      presenterId: String(r.presenter_id),
      fullName: r.full_name,
      institution: filled(r.institution),
      yearOfStudy: filled(r.year_of_study),
      title: filled(r.title),
      bio: filled(r.bio),
      photoUrl: r.avatar_path ? (photos.get(r.avatar_path) ?? null) : null,
      roomName: filled(r.room_name),
      talk: r.talk ?? null,
      award: isAward(r.award) ? r.award : null,
      citation: filled(r.citation),
      fileName: r.file_name,
      view,
      fileSize: Number(r.file_size) || 0,
      submittedAt: r.submitted_at,
    });
  }
  return out;
});

export const getWorkshops = cache(async (): Promise<Workshop[]> => {
  const db = createPublicClient();
  if (!db) return withLeads(seed.seedWorkshops, seed.seedSpeakers);
  const [edition, speakers] = await Promise.all([getEdition(), getSpeakers()]);
  const { data, error } = await db
    .from("workshops")
    .select("*")
    .eq("edition_id", edition.id)
    .eq("published", true)
    .order("number");
  if (error) logError("workshops", error);
  return withLeads((data ?? []).map(mapWorkshop), speakers);
});

export const getAnnouncements = cache(async (): Promise<Announcement[]> => {
  const db = createPublicClient();
  if (!db) return seed.seedAnnouncements;
  const { data, error } = await db
    .from("announcements")
    .select("*")
    .eq("published", true)
    .eq("audience", "public")
    .order("pinned", { ascending: false })
    .order("published_at", { ascending: false })
    .limit(10);
  if (error) logError("announcements", error);
  return (data ?? []).map((r) => ({
    id: String(r.id),
    title: String(r.title),
    body: String(r.body ?? ""),
    level: r.level,
    audience: r.audience,
    pinned: Boolean(r.pinned),
    publishedAt: String(r.published_at),
  }));
});

export const getFaqs = cache(async (): Promise<Faq[]> => {
  const db = createPublicClient();
  if (!db) return seed.seedFaqs;
  const { data, error } = await db.from("faqs").select("*").eq("published", true).order("sort");
  if (error) logError("faqs", error);
  return (data ?? []).map((r) => ({
    id: String(r.id),
    question: String(r.question),
    answer: String(r.answer),
    category: String(r.category),
  }));
});

export const getOpportunities = cache(async (): Promise<Opportunity[]> => {
  const db = createPublicClient();
  if (!db) return seed.seedOpportunities;
  const { data, error } = await db
    .from("opportunities")
    .select("*")
    .eq("published", true)
    .order("deadline", { ascending: true, nullsFirst: false });
  if (error) logError("opportunities", error);
  return (data ?? []).map((r) => ({
    id: String(r.id),
    slug: String(r.slug),
    title: String(r.title),
    category: String(r.category),
    organisation: str(r.organisation),
    summary: String(r.summary ?? ""),
    description: String(r.description ?? ""),
    eligibility: str(r.eligibility),
    deadline: str(r.deadline),
    url: str(r.url),
    isExample: Boolean(r.is_example),
  }));
});

export const getGallery = cache(async (): Promise<GalleryAsset[]> => {
  const db = createPublicClient();
  if (!db) return seed.seedGallery;
  const { data, error } = await db
    .from("gallery_assets")
    .select("*")
    .eq("published", true)
    .order("year", { ascending: false })
    .order("sort");
  if (error) logError("gallery", error);
  return (data ?? []).map((r) => ({
    id: String(r.id),
    year: Number(r.year),
    kind: r.kind,
    url: String(r.url),
    thumbnailUrl: str(r.thumbnail_url),
    caption: String(r.caption ?? ""),
    alt: String(r.alt ?? ""),
    width: Number(r.width),
    height: Number(r.height),
    downloadable: Boolean(r.downloadable),
    credit: str(r.credit),
  }));
});

export const getPartners = cache(async (): Promise<Partner[]> => {
  const db = createPublicClient();
  if (!db) return seed.seedPartners;
  const { data, error } = await db.from("partners").select("*").eq("published", true).order("sort");
  if (error) logError("partners", error);
  return (data ?? []).map((r) => ({
    id: String(r.id),
    name: String(r.name),
    logoUrl: str(r.logo_url),
    url: str(r.url),
    relationship: String(r.relationship),
  }));
});

export function mapSponsor(r: Row): Sponsor {
  return {
    id: String(r.id),
    name: String(r.name),
    contribution: String(r.contribution ?? ""),
    description: str(r.description) || null,
    url: str(r.url) || null,
    logoUrl: str(r.logo_url) || null,
    onCard: r.show_on_card == null ? true : Boolean(r.show_on_card),
  };
}

/** Published sponsors, in the committee's order. Falls back to the bundled list until the table exists. */
export const getSponsors = cache(async (): Promise<Sponsor[]> => {
  const db = createPublicClient();
  if (!db) return seed.seedSponsors;
  const { data, error } = await db.from("sponsors").select("*").eq("published", true).order("sort").order("name");
  if (error) {
    logError("sponsors", error);
    return seed.seedSponsors;
  }
  return (data ?? []).map(mapSponsor);
});

export const getCommittee = cache(async (): Promise<CommitteeMember[]> => {
  const db = createPublicClient();
  if (!db) return seed.seedCommittee.map(withExtras);
  const [{ data, error }, teams] = await Promise.all([db.from("committee_members").select("*").eq("published", true).order("sort"), getSupportingCommittee(db)]);
  if (error) logError("committee", error);
  const accounts = new Map(teams.map((m) => [m.id.slice(2), m]));
  const written: CommitteeMember[] = (data ?? []).map((r) => {
    // A row linked to a team member's account fills its blanks from the account.
    const a = r.profile_id ? accounts.get(String(r.profile_id)) : undefined;
    return {
      id: String(r.id),
      name: String(r.name),
      role: String(r.role),
      // Before the committee profiles migration, every row is the executive.
      group: r.committee_group === "supporting" ? "supporting" : "executive",
      contributions: filled(r.contributions),
      team: a?.team ?? null,
      institution: filled(r.institution) ?? a?.institution ?? null,
      yearOfStudy: a?.yearOfStudy ?? null,
      bio: filled(r.bio) ?? a?.bio ?? null,
      photoUrl: filled(r.photo_url) ?? a?.photoUrl ?? null,
      links: Array.isArray(r.links) ? r.links : [],
    };
  });
  // Someone written up in Admin > Committee is shown from there, not twice.
  const linked = new Set((data ?? []).map((r) => (r.profile_id ? String(r.profile_id) : "")));
  const named = new Set(written.map((m) => m.name.trim().toLowerCase()));
  return [...written, ...teams.filter((m) => !linked.has(m.id.slice(2)) && !named.has(m.name.trim().toLowerCase()))].map(withExtras);
});

/** A missing photo or a first-name-only name, filled in from COMMITTEE_EXTRAS. */
function withExtras(m: CommitteeMember): CommitteeMember {
  const x = COMMITTEE_EXTRAS[m.name.trim().toLowerCase()];
  if (!x) return m;
  const name = x.name && m.name.trim().split(/\s+/).length === 1 ? x.name : m.name;
  return { ...m, name, photoUrl: m.photoUrl ?? x.photoUrl ?? null };
}

type SupportingRow = { id: string; full_name: string; team: string | null; committee_position: string | null; institution: string | null; year_of_study: string | null; bio: string | null; avatar_path: string | null };

/**
 * The academic, publicity, finance and logistics teams, from their accounts.
 * The database decides who is listed and only lets visitors open those
 * people's photos, through links that last an hour.
 */
async function getSupportingCommittee(db: NonNullable<ReturnType<typeof createPublicClient>>): Promise<CommitteeMember[]> {
  const { data, error } = await db.rpc("public_supporting_committee");
  if (error) {
    // Before the supporting committee SQL is run, there is no one to list.
    if (error.code !== "PGRST202") logError("supporting committee", error);
    return [];
  }
  const rows = (data ?? []) as SupportingRow[];
  const photos = await signAvatars(db, rows.map((r) => r.avatar_path));
  return rows.map((r) => ({
    id: `p-${r.id}`,
    name: r.full_name,
    role: r.committee_position ?? teamLabel(r.team),
    group: "supporting" as const,
    contributions: null,
    team: r.team ?? "supporting_committee",
    institution: r.institution,
    yearOfStudy: r.year_of_study,
    bio: r.bio,
    photoUrl: r.avatar_path ? (photos.get(r.avatar_path) ?? null) : null,
    links: [],
  }));
}

export const getMapPlaces = cache(async (): Promise<MapPlace[]> => {
  const db = createPublicClient();
  if (!db) return seed.seedMapPlaces;
  const { data, error } = await db.from("map_places").select("*").eq("published", true).order("sort").order("name");
  if (error) {
    logError("map_places", error);
    // Before the map migration is applied, fall back to the bundled places.
    return seed.seedMapPlaces;
  }
  const num = (v: unknown) => (v == null ? null : Number(v));
  return (data ?? []).map((r) => ({
    id: String(r.id),
    slug: String(r.slug),
    name: String(r.name),
    code: str(r.code),
    kind: String(r.kind) as MapPlaceKind,
    description: String(r.description ?? ""),
    lat: num(r.lat),
    lng: num(r.lng),
    parentId: str(r.parent_id),
    roomId: str(r.room_id),
    directions: str(r.directions),
    locationConfirmed: Boolean(r.location_confirmed),
  }));
});

export const getTimeline = cache(async (): Promise<TimelineEvent[]> => {
  const db = createPublicClient();
  if (!db) return seed.seedTimeline;
  const { data, error } = await db
    .from("timeline_events")
    .select("*")
    .eq("published", true)
    .eq("verified", true)
    .order("sort");
  if (error) logError("timeline", error);
  return (data ?? []).map((r) => ({
    id: String(r.id),
    year: String(r.year),
    title: String(r.title),
    description: String(r.description ?? ""),
  }));
});

export const getResources = cache(async (): Promise<Resource[]> => {
  const db = createPublicClient();
  if (!db) return seed.seedResources;
  const { data, error } = await db.from("resources").select("*").eq("published", true).order("sort");
  if (error) logError("resources", error);
  return (data ?? []).map((r) => ({
    id: String(r.id),
    title: String(r.title),
    category: String(r.category),
    summary: String(r.summary ?? ""),
    url: str(r.url),
    isExample: Boolean(r.is_example),
  }));
});

export const getShowcase = cache(async (): Promise<ShowcaseItem[]> => {
  const db = createPublicClient();
  if (!db) return seed.seedShowcase;
  const { data, error } = await db.from("showcase_abstracts").select("*").order("year", { ascending: false });
  if (error) logError("showcase", error);
  return (data ?? []).map((r) => ({
    id: String(r.id),
    title: String(r.title),
    authors: [r.presenting_author, r.co_authors].filter(Boolean).join(", "),
    university: String(r.university),
    category: String(r.category),
    summary: String(r.summary ?? ""),
    year: Number(r.year),
  }));
});

/** Everything the programme, conference and event-day views need, in one call. */
export const getConferenceBundle = cache(async () => {
  const [edition, sessions, speakers, workshops, rooms, announcements] = await Promise.all([
    getEdition(),
    getSessions(),
    getSpeakers(),
    getWorkshops(),
    getRooms(),
    getAnnouncements(),
  ]);
  return { edition, sessions, speakers, workshops, rooms, announcements };
});

/** Whether the post-conference booklet is out on the Release page. Off if the switch can't be read. */
export const getBookletReleased = cache(async (): Promise<boolean> => {
  const db = createPublicClient();
  if (!db) return false;
  const { data, error } = await db.from("site_switches").select("enabled").eq("key", "booklet_release").maybeSingle();
  return error || !data ? false : data.enabled;
});

/** Whether the public website is open (the owner's switch). Open if the switch can't be read. */
export const getSiteOpen = cache(async (): Promise<boolean> => {
  const db = createPublicClient();
  if (!db) return true;
  const { data, error } = await db.from("site_switches").select("enabled").eq("key", "site_open").maybeSingle();
  return error || !data ? true : data.enabled;
});

export type FeedbackQuote = { quote: string; who: "delegate" | "presenter" | "committee" };

/**
 * Comments from the conference feedback that the committee chose for the
 * homepage. Only from people who said they can be quoted, and without names.
 */
export const getFeedbackQuotes = cache(async (): Promise<FeedbackQuote[]> => {
  const db = createPublicClient();
  if (!db) return [];
  const { data, error } = await db.rpc("public_feedback_quotes");
  if (error) {
    // Before the feedback quotes SQL is run, there is nothing to show.
    if (error.code !== "PGRST202") logError("feedback quotes", error);
    return [];
  }
  return ((data ?? []) as { quote: string | null; who: string }[])
    .filter((r) => r.quote?.trim())
    .map((r) => ({ quote: r.quote!.trim(), who: r.who === "presenter" || r.who === "committee" ? r.who : "delegate" }));
});
