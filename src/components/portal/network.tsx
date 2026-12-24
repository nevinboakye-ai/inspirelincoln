"use client";
import Link from "next/link";
import { useActionState, useCallback, useDeferredValue, useMemo, useState } from "react";
import { Avatar } from "@/components/ui/avatar";
import { ArrowRight, Loader2, Mail, Search } from "lucide-react";
import { Drawer } from "@/components/ui/drawer";
import { saveNetworkCard } from "@/app/portal/actions";
import { submitWithoutReset } from "@/lib/use-action-form";
import { Field, inputClass } from "@/components/forms/field";
import { Badge } from "@/components/ui/badge";
import { ResultBanner } from "@/components/portal/profile-forms";
import { ACCOUNT_TYPE_LABEL, COMMITTEE_TYPES, EXEC_TYPES } from "@/lib/accounts";
import { InstagramMark } from "@/components/ui/social";
import { UniLogo } from "@/components/ui/uni-logo";
import { uniKey, type LogoMap } from "@/lib/university-logos";
import { instagramUrl } from "@/lib/instagram";
import { Crown, Star, Stethoscope } from "lucide-react";
import { isProfessional } from "@/lib/network-professionals";
import type { AccountType } from "@/lib/types";
import { MessageButton } from "@/components/messages/message-button";
import { ManagePerson, type ManagedPerson, type ManageRights } from "@/components/admin/manage-person";

export type Delegate = {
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
  /** A short-lived link to their photo, added by the server. */
  avatar_url?: string | null;
  instagram?: string | null;
  /** Every role they hold. */
  roles?: AccountType[];
  /**
   * False for people without an account: those on the selected list who haven't set one up
   * (only the committee sees these), and professionals listed from the Speakers page.
   */
  joined: boolean;
  /** Professionals: their job title, from the Speakers page. */
  position?: string | null;
  /** Professionals: what they did on the day, e.g. "Keynote speaker · Workshop lead". */
  pro_label?: string | null;
  /** Professionals on the Speakers page: their page there. */
  speaker_slug?: string | null;
};

type CardProfile = {
  bio: string | null;
  linkedinUrl: string | null;
  instagram: string | null;
  networkShowEmail: boolean;
  email: string;
  /** Oral and poster presenters only: whether they're shown on the public Presenters page. */
  publicOralListed?: boolean;
  /** Speakers, workshop leads and judges, who aren't students. */
  professional?: boolean;
};

export function NetworkCardForm({ profile }: { profile: CardProfile }) {
  const [state, action, pending] = useActionState(saveNetworkCard, null);
  const [bio, setBio] = useState(profile.bio ?? "");
  const fe = (k: string) => state?.fieldErrors?.[k];
  return (
    <form onSubmit={submitWithoutReset(action)} noValidate className="space-y-5">
      <ResultBanner state={state} />
      <Field id="bio" label="Short bio" error={fe("bio")} hint={`${profile.professional ? "Your role and specialty, what you're working on, and how students can get in touch or get involved." : "What you study, what you're working on (research, projects, societies, sport or anything else outside the course), and what you'd like to talk about on the day."} ${600 - bio.length} characters left.`}>
        <textarea
          id="bio"
          name="bio"
          rows={3}
          maxLength={600}
          value={bio}
          onChange={(e) => setBio(e.target.value)}
          className={inputClass}
          aria-invalid={Boolean(fe("bio"))}
          aria-describedby={fe("bio") ? "bio-error" : undefined}
        />
      </Field>
      <Field id="linkedin" label="LinkedIn profile" error={fe("linkedin")} hint="For example linkedin.com/in/your-name">
        <input
          id="linkedin"
          name="linkedin"
          type="url"
          inputMode="url"
          defaultValue={profile.linkedinUrl ?? ""}
          placeholder="https://www.linkedin.com/in/"
          className={inputClass}
          aria-invalid={Boolean(fe("linkedin"))}
          aria-describedby={fe("linkedin") ? "linkedin-error" : undefined}
        />
      </Field>
      <Field id="instagram" label="Instagram" error={fe("instagram")} hint="Your username, for example @your.name">
        <div className="relative">
          <span aria-hidden className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-slate">@</span>
          <input
            id="instagram"
            name="instagram"
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
            defaultValue={profile.instagram ?? ""}
            placeholder="your.name"
            className={`${inputClass} pl-9`}
            aria-invalid={Boolean(fe("instagram"))}
            aria-describedby={fe("instagram") ? "instagram-hint instagram-error" : "instagram-hint"}
          />
        </div>
      </Field>
      <fieldset className="space-y-3">
        <legend className="sr-only">What to share</legend>
        <label className="flex items-start gap-3 text-sm text-slate-700">
          <input type="checkbox" name="showEmail" defaultChecked={profile.networkShowEmail} className="mt-0.5 size-5 shrink-0 accent-navy" />
          <span>
            Show my email (<span className="break-all">{profile.email}</span>) to {profile.professional ? "delegates" : "other delegates"}
          </span>
        </label>
        {profile.publicOralListed !== undefined && (
          <label className="flex items-start gap-3 text-sm text-slate-700">
            <input type="hidden" name="publicOralAsked" value="on" />
            <input type="checkbox" name="publicOral" defaultChecked={profile.publicOralListed} className="mt-0.5 size-5 shrink-0 accent-navy" />
            <span>
              Show my photo, bio and presentation title on the public{" "}
              <Link href="/presenters" className="font-semibold text-electric-600 underline underline-offset-4">Presenters page</Link>. Untick to hide yourself there.
            </span>
          </label>
        )}
      </fieldset>
      <button type="submit" disabled={pending} className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-[3px] bg-navy px-6 font-ui font-semibold text-paper hover:bg-navy-700 disabled:opacity-60 sm:w-auto">
        {pending && <Loader2 aria-hidden className="size-4 animate-spin" />} Save my card
      </button>
    </form>
  );
}

function LinkedInMark() {
  return (
    <svg aria-hidden viewBox="0 0 24 24" className="size-4" fill="currentColor">
      <path d="M20.45 20.45h-3.56v-5.57c0-1.33-.02-3.04-1.85-3.04-1.85 0-2.14 1.45-2.14 2.94v5.67H9.35V9h3.41v1.56h.05c.48-.9 1.64-1.85 3.37-1.85 3.6 0 4.27 2.37 4.27 5.46v6.28ZM5.34 7.43a2.06 2.06 0 1 1 0-4.13 2.06 2.06 0 0 1 0 4.13ZM7.12 20.45H3.56V9h3.56v11.45ZM22.22 0H1.77C.79 0 0 .77 0 1.73v20.54C0 23.23.79 24 1.77 24h20.45c.98 0 1.78-.77 1.78-1.73V1.73C24 .77 23.2 0 22.22 0Z" />
    </svg>
  );
}

const TONE_STYLE: Record<string, { band: string; avatar: string }> = {
  oral_presenter: { band: "bg-gold", avatar: "bg-gold/25 text-midnight" },
  poster_presenter: { band: "bg-cyan", avatar: "bg-cyan/20 text-navy" },
  delegate: { band: "bg-navy", avatar: "bg-navy text-cyan" },
  oral_waitlist: { band: "bg-navy", avatar: "bg-navy text-cyan" },
  speaker: { band: "bg-gold-600", avatar: "bg-midnight text-gold-300" },
  judge: { band: "bg-gold-600", avatar: "bg-midnight text-gold-300" },
  other: { band: "bg-midnight", avatar: "bg-midnight text-gold-300" },
};
const toneFor = (t: AccountType) => TONE_STYLE[t] ?? TONE_STYLE.other;
const rolesOfP = (p: Delegate) => (p.roles?.length ? p.roles : [p.account_type]);
/** President, vice president and executive committee first, then each team in turn, then everyone else. */
const RANK: AccountType[] = ["president", "vice_president", "executive_committee", ...COMMITTEE_TYPES.filter((t) => !EXEC_TYPES.includes(t))];
const rankOf = (p: Delegate) => Math.min(...rolesOfP(p).map((r) => (RANK.includes(r) ? RANK.indexOf(r) : 99)));
const isExec = (p: Delegate) => rolesOfP(p).some((r) => EXEC_TYPES.includes(r));
const isCommittee = (p: Delegate) => rankOf(p) < 99;
/** Their committee role, most senior first. */
const committeeRole = (p: Delegate) => {
  const top = RANK[rankOf(p)];
  return top ? ACCOUNT_TYPE_LABEL[top] : null;
};
const roleLabel = (p: Delegate) => p.committee_position || committeeRole(p) || p.pro_label || ACCOUNT_TYPE_LABEL[p.account_type];
/** The line under a name: medical school and year for students, job title and organisation for professionals. */
const metaLine = (p: Delegate) => (isProfessional(p) ? [p.position, p.institution] : [p.institution, p.year_of_study]).filter(Boolean) as string[];

export function NetworkDirectory({
  people,
  me,
  logos = {},
  manage,
  messageable,
}: {
  people: Delegate[];
  me: string;
  logos?: LogoMap;
  /** Who the viewer can message. Omit to hide the Message button. */
  messageable?: Set<string> | string[];
  /** Committee tools for each person, keyed by their network id. Only for people allowed to manage accounts. */
  manage?: { rights: ManageRights; people: Record<string, ManagedPerson> };
}) {
  const canMessage = useMemo(() => new Set(messageable ?? []), [messageable]);
  const [q, setQ] = useState("");
  const [uni, setUni] = useState("");
  const [openId, setOpenId] = useState<string | null>(null);
  const query = useDeferredValue(q.trim().toLowerCase());
  const unis = useMemo(() => [...new Set(people.map((p) => p.institution).filter(Boolean) as string[])].sort(), [people]);
  const shown = useMemo(
    () =>
      people.filter(
        (p) =>
          (!uni || p.institution === uni) &&
          (!query || [p.full_name, p.institution, p.bio, p.year_of_study, p.position, p.pro_label].some((v) => v?.toLowerCase().includes(query))),
      ),
    [people, uni, query],
  );
  const committee = useMemo(
    () => shown.filter(isCommittee).sort((a, b) => rankOf(a) - rankOf(b) || a.full_name.localeCompare(b.full_name)),
    [shown],
  );
  const pros = useMemo(() => shown.filter((p) => !isCommittee(p) && isProfessional(p)), [shown]);
  const delegates = useMemo(() => shown.filter((p) => !isCommittee(p) && !isProfessional(p)), [shown]);
  const selected = people.find((p) => p.id === openId) ?? null;
  const close = useCallback(() => setOpenId(null), []);
  /** Whether to offer a Message button: the database has already decided who you can message. */
  const reachable = (p: Delegate) => p.id !== me && p.joined && canMessage.has(p.id);

  return (
    <section aria-labelledby="people-title" className="space-y-4">
      <h2 id="people-title" className="font-display text-xl text-ink">
        Who&apos;s on the network <span className="text-slate">({people.length})</span>
      </h2>
      <div className="grid gap-3 sm:grid-cols-[1fr_16rem]">
        <label className="relative block">
          <span className="sr-only">Search the network</span>
          <Search aria-hidden className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-slate" />
          <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search by name, university or interest" className={`${inputClass} pl-10`} />
        </label>
        <label className="block">
          <span className="sr-only">University</span>
          <select value={uni} onChange={(e) => setUni(e.target.value)} className={inputClass}>
            <option value="">All universities</option>
            {unis.map((u) => (
              <option key={u} value={u}>{u}</option>
            ))}
          </select>
        </label>
      </div>
      <p className="sr-only" role="status" aria-live="polite">
        {shown.length} {shown.length === 1 ? "person" : "people"} shown
      </p>

      {shown.length === 0 ? (
        <p className="rounded-xl border border-dashed border-navy/15 bg-white p-8 text-center text-slate-700">
          {people.length === 0 ? "No one is listed yet. Add your card above to be the first." : "No one matches that search."}
        </p>
      ) : (
        <div className="space-y-8">
          {committee.length > 0 && (
            <div>
              <h3 className="mb-3 flex items-center gap-2 font-ui text-xs font-semibold uppercase tracking-[0.18em] text-gold-700">
                <Crown aria-hidden className="size-4" /> The committee <span className="font-normal normal-case tracking-normal text-slate">({committee.length})</span>
              </h3>
              <ul className="grid grid-cols-2 gap-2.5 sm:gap-3 xl:grid-cols-3">
                {committee.map((p) => (
                  <li key={p.id} className="relative">
                    <CommitteeCard p={p} me={me} logo={logos[uniKey(p.institution)]} onOpen={() => setOpenId(p.id)} messageable={reachable(p)} />
                    {reachable(p) && <CardMessage p={p} variant={isExec(p) ? "dark" : "gold"} />}
                  </li>
                ))}
              </ul>
            </div>
          )}
          {pros.length > 0 && (
            <div>
              <h3 className="mb-3 flex items-center gap-2 font-ui text-xs font-semibold uppercase tracking-[0.18em] text-gold-700">
                <Stethoscope aria-hidden className="size-4" /> Speakers, workshop leads and judges <span className="font-normal normal-case tracking-normal text-slate">({pros.length})</span>
              </h3>
              <ul className="grid grid-cols-2 gap-2.5 sm:gap-3 xl:grid-cols-3">
                {pros.map((p) => (
                  <li key={p.id} className="relative">
                    <PersonCard p={p} me={me} logo={logos[uniKey(p.institution)]} onOpen={() => setOpenId(p.id)} messageable={reachable(p)} />
                    {reachable(p) && <CardMessage p={p} variant="outline" />}
                  </li>
                ))}
              </ul>
            </div>
          )}
          {delegates.length > 0 && (
            <div>
              {(committee.length > 0 || pros.length > 0) && (
                <h3 className="mb-3 font-ui text-xs font-semibold uppercase tracking-[0.18em] text-slate">
                  Delegates <span className="font-normal normal-case tracking-normal">({delegates.length})</span>
                </h3>
              )}
        <ul className="grid grid-cols-2 gap-2.5 sm:gap-3 xl:grid-cols-3">
          {delegates.map((p) => (
              <li key={p.id} className="relative">
                <PersonCard p={p} me={me} logo={logos[uniKey(p.institution)]} onOpen={() => setOpenId(p.id)} messageable={reachable(p)} />
                {reachable(p) && <CardMessage p={p} variant="outline" />}
              </li>
          ))}
        </ul>
            </div>
          )}
        </div>
      )}

      <Drawer open={Boolean(selected)} onClose={close} label={selected ? `${selected.full_name}'s profile` : "Profile"}>
        {selected && (
          <>
            <PersonDetail p={selected} me={me} logo={logos[uniKey(selected.institution)]} canMessage={reachable(selected)} />
            {manage?.people[selected.id] && <ManagePerson key={selected.id} person={manage.people[selected.id]} rights={manage.rights} onRemoved={close} />}
          </>
        )}
      </Drawer>
    </section>
  );
}

// Cards sit two to a row on phones, so there they stack: photo on top,
// name and university centred underneath, and the bio left for the profile.
const PERSON_ROW = "flex flex-col items-center gap-2 text-center sm:flex-row sm:gap-3.5 sm:text-left";
const NAME = "line-clamp-2 break-words text-sm font-semibold sm:line-clamp-1 sm:text-base";
const META = "mt-0.5 flex items-center justify-center gap-1.5 text-xs sm:justify-start sm:text-sm";
const FOOT = "mt-auto flex flex-col items-center gap-2 pt-3 sm:flex-row sm:justify-between sm:pt-4";


/** A delegate's or professional's card. */
function PersonCard({ p, me, logo, onOpen, messageable }: { p: Delegate; me: string; logo?: string; onOpen: () => void; messageable?: boolean }) {
  const tone = toneFor(p.account_type);
  const pro = isProfessional(p);
  const meta = metaLine(p);
  return (
    <button
      type="button"
      onClick={onOpen}
      aria-haspopup="dialog"
      className="group relative flex h-full w-full flex-col overflow-hidden rounded-xl border border-navy/10 bg-white text-left shadow-[0_1px_2px_rgba(12,24,44,0.06)] transition-[transform,box-shadow,border-color] duration-300 ease-[var(--ease-out-expo)] hover:-translate-y-1 hover:border-navy/25 hover:shadow-[0_22px_44px_-26px_rgba(26,49,84,0.55)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-electric-600"
    >
      <span aria-hidden className={`h-1.5 w-full ${tone.band}`} />
      <span className="flex flex-1 flex-col p-3 sm:p-5">
        <span className={PERSON_ROW}>
          <Avatar url={p.avatar_url} name={p.full_name} className="size-14 transition-transform duration-300 group-hover:scale-105 sm:size-12" fallbackClassName={`text-sm ${tone.avatar}`} />
          <span className={`w-full min-w-0 sm:w-auto ${messageable ? "sm:pr-9" : ""}`}>
            <span className={`${NAME} text-ink`}>
              {p.full_name}
              {p.id === me && <span className="ml-1.5 text-xs font-normal text-slate">(you)</span>}
            </span>
            <span className={`${META} text-slate-700`}>
              {!pro && <UniLogo src={logo} name={p.institution} className="size-5 p-0.5" />}
              <span className="min-w-0 line-clamp-2 sm:line-clamp-1">
                {meta[0] ?? " "}
                {meta[1] && <span className="hidden sm:inline">{` · ${meta[1]}`}</span>}
              </span>
            </span>
          </span>
        </span>
        {p.bio && <span className="mt-3 hidden text-sm leading-relaxed text-slate-700 sm:line-clamp-2">{p.bio}</span>}
        <span className={FOOT}>
          {p.account_type !== "delegate" || pro ? (
            <Badge tone={pro ? "gold" : p.account_type.endsWith("presenter") ? "violet" : "neutral"}>{roleLabel(p)}</Badge>
          ) : (
            <span className="hidden sm:block" />
          )}
          <span className="hidden items-center gap-1 font-ui text-xs font-semibold text-electric-600 sm:inline-flex">
            View profile <ArrowRight aria-hidden className="size-3.5 transition-transform duration-300 group-hover:translate-x-0.5" />
          </span>
        </span>
      </span>
    </button>
  );
}

/**
 * The committee's cards stand out from delegates': the executive committee's
 * are gold, the rest of the team's are dark with a gold edge.
 */
function CommitteeCard({ p, me, logo, onOpen, messageable }: { p: Delegate; me: string; logo?: string; onOpen: () => void; messageable?: boolean }) {
  const exec = isExec(p);
  const team = committeeRole(p);
  const c = exec
    ? {
        card: "bg-[linear-gradient(135deg,var(--color-gold-300)_0%,var(--color-gold)_55%,#c9a24c_100%)] text-midnight ring-gold-600/60 shadow-[0_18px_40px_-24px_rgba(122,92,20,0.75)] hover:shadow-[0_26px_50px_-22px_rgba(122,92,20,0.8)]",
        strip: "bg-midnight",
        grid: "opacity-[0.07] invert",
        crest: "opacity-[0.12] invert",
        ring: "ring-midnight",
        fallback: "bg-midnight text-sm text-gold-300",
        you: "text-midnight/70",
        meta: "text-midnight/80",
        bio: "text-midnight/85",
        badge: "bg-midnight text-gold-300",
        view: "text-midnight",
      }
    : {
        card: "bg-midnight text-paper ring-white/10 shadow-[0_18px_40px_-26px_rgba(12,24,44,0.9)] hover:shadow-[0_26px_50px_-24px_rgba(12,24,44,0.9)]",
        strip: "bg-gold/70",
        grid: "opacity-[0.14]",
        crest: "opacity-[0.06]",
        ring: "ring-gold/40",
        fallback: "bg-paper/10 text-sm text-gold-300",
        you: "text-paper/60",
        meta: "text-paper/70",
        bio: "text-paper/75",
        badge: "bg-gold/15 text-gold-300 ring-1 ring-inset ring-gold/30",
        view: "text-gold-300",
      };
  return (
    <button
      type="button"
      onClick={onOpen}
      aria-haspopup="dialog"
      className={`group relative flex h-full w-full flex-col overflow-hidden rounded-xl text-left ring-1 transition-[transform,box-shadow] duration-300 ease-[var(--ease-out-expo)] hover:-translate-y-1 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-electric-600 ${c.card}`}
    >
      <span aria-hidden className={`h-1.5 w-full ${c.strip}`} />
      <span aria-hidden className={`lanyard-grid pointer-events-none absolute inset-0 ${c.grid}`} />
      {exec && <span aria-hidden className="pointer-events-none absolute inset-0 bg-[linear-gradient(115deg,transparent_30%,rgba(255,255,255,0.35)_45%,transparent_60%)] opacity-0 transition-opacity duration-500 group-hover:opacity-100 motion-reduce:transition-none" />}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/brand/crest-white.png" alt="" aria-hidden className={`pointer-events-none absolute -bottom-6 -right-4 h-28 w-auto ${c.crest}`} />
      <span className="relative flex flex-1 flex-col p-3 sm:p-5">
        <span className={PERSON_ROW}>
          <Avatar url={p.avatar_url} name={p.full_name} className={`size-14 ring-2 transition-transform duration-300 group-hover:scale-105 sm:size-12 ${c.ring}`} fallbackClassName={c.fallback} />
          <span className={`w-full min-w-0 sm:w-auto ${messageable ? "sm:pr-9" : ""}`}>
            <span className={NAME}>
              {p.full_name}
              {p.id === me && <span className={`ml-1.5 text-xs font-normal ${c.you}`}>(you)</span>}
            </span>
            <span className={`${META} ${c.meta}`}>
              <UniLogo src={logo} name={p.institution} className="size-5 p-0.5" />
              <span className="min-w-0 line-clamp-2 sm:line-clamp-1">
                            {p.institution || (p.year_of_study ? null : " ")}
                            {p.year_of_study && <span className={p.institution ? "hidden sm:inline" : undefined}>{p.institution ? ` · ${p.year_of_study}` : p.year_of_study}</span>}
                          </span>
            </span>
          </span>
        </span>
        {p.bio && <span className={`mt-3 hidden text-sm leading-relaxed sm:line-clamp-2 ${c.bio}`}>{p.bio}</span>}
        <span className={FOOT}>
          <span className={`inline-flex min-w-0 max-w-full items-center gap-1.5 rounded-full px-2.5 py-1 font-ui text-[0.62rem] font-semibold uppercase tracking-[0.1em] sm:text-[0.68rem] sm:tracking-[0.12em] ${c.badge}`}>
            {exec && <Star aria-hidden className="size-3 shrink-0 fill-current" />}
            <span className="truncate">{p.committee_position || team}</span>
          </span>
          <span className={`hidden shrink-0 items-center gap-1 font-ui text-xs font-semibold sm:inline-flex ${c.view}`}>
            View <ArrowRight aria-hidden className="size-3.5 transition-transform duration-300 group-hover:translate-x-0.5" />
          </span>
        </span>
        {p.committee_position && team && <span className="sr-only">, {team}</span>}
      </span>
    </button>
  );
}

/**
 * The round Message button in a card's top corner. It sits beside the card's
 * own button rather than inside it, so each stays a separate control.
 */
function CardMessage({ p, variant }: { p: Delegate; variant: "outline" | "gold" | "dark" }) {
  return <MessageButton icon personId={p.id} name={p.full_name} variant={variant} className="absolute right-2 top-3.5 sm:right-3 sm:top-4" />;
}

function PersonDetail({ p, me, logo, canMessage }: { p: Delegate; me: string; logo?: string; canMessage?: boolean }) {
  const tone = toneFor(p.account_type);
  const pro = isProfessional(p);
  return (
    <div>
      <div className="relative overflow-hidden bg-midnight px-6 pb-7 pt-10 text-paper sm:px-8">
        <div aria-hidden className="lanyard-grid pointer-events-none absolute inset-0 opacity-20" />
        <div className="relative flex items-center gap-4">
          <Avatar url={p.avatar_url} name={p.full_name} className="size-16 ring-4 ring-white/10 sm:size-20" fallbackClassName={`text-lg ${tone.avatar}`} />
          <div className="min-w-0">
            <h3 className="font-display text-2xl leading-tight">
              {p.full_name}
              {p.id === me && <span className="ml-2 align-middle text-sm font-normal text-paper/60">(you)</span>}
            </h3>
            <p className="mt-1 text-sm text-gold-300">{roleLabel(p)}</p>
          </div>
        </div>
        {canMessage && p.id !== me && p.joined && (
          <MessageButton personId={p.id} name={p.full_name} variant="gold" label={`Message ${p.full_name.split(/\s+/)[0]}`} className="relative mt-5 w-full sm:w-auto [&>button]:min-h-12 [&>button]:w-full [&>button]:rounded-xl" />
        )}
      </div>
      <span aria-hidden className={`block h-1.5 w-full ${tone.band}`} />
      <dl className="grid gap-5 px-6 py-6 sm:px-8">
        {pro && p.position && (
          <div>
            <dt className="eyebrow text-slate">Role</dt>
            <dd className="mt-1 text-ink">{p.position}</dd>
          </div>
        )}
        {p.institution && (
          <div>
            <dt className="eyebrow text-slate">{pro ? "Organisation" : "Medical school"}</dt>
            <dd className="mt-1.5 flex items-center gap-3 text-ink">
              {!pro && <UniLogo src={logo} name={p.institution} fallback className="size-11 text-[0.62rem]" />}
              {p.institution}
            </dd>
          </div>
        )}
        {p.year_of_study && (
          <div>
            <dt className="eyebrow text-slate">Year of study</dt>
            <dd className="mt-1 text-ink">{p.year_of_study}</dd>
          </div>
        )}
        <div>
          <dt className="eyebrow text-slate">About</dt>
          <dd className="mt-1 whitespace-pre-line leading-relaxed text-slate-700">{p.bio || "They haven't added a bio yet."}</dd>
        </div>
        {p.speaker_slug && (
          <div>
            <Link href={`/speakers/${p.speaker_slug}`} className="inline-flex items-center gap-1.5 font-ui text-sm font-semibold text-electric-600 underline underline-offset-4">
              Their page on the Speakers page <ArrowRight aria-hidden className="size-3.5" />
            </Link>
          </div>
        )}
      </dl>
      {(p.linkedin_url || p.instagram || p.email) && (
        <div className="flex flex-wrap gap-3 border-t border-navy/10 px-6 py-5 sm:px-8">
          {p.instagram && (
            <a href={instagramUrl(p.instagram)} target="_blank" rel="noopener noreferrer nofollow" className="inline-flex min-h-11 items-center gap-2 rounded-[3px] border border-navy/15 px-4 text-sm font-semibold text-ink hover:border-navy/35">
              <InstagramMark /> @{p.instagram}<span className="sr-only"> on Instagram (opens in a new tab)</span>
            </a>
          )}
          {p.linkedin_url && (
            <a href={p.linkedin_url} target="_blank" rel="noopener noreferrer nofollow" className="inline-flex min-h-11 items-center gap-2 rounded-[3px] bg-navy px-4 text-sm font-semibold text-paper hover:bg-navy-700">
              <LinkedInMark /> LinkedIn<span className="sr-only"> (opens in a new tab)</span>
            </a>
          )}
          {p.email && (
            <a href={`mailto:${p.email}`} className="inline-flex min-h-11 min-w-0 items-center gap-2 rounded-[3px] border border-navy/15 px-4 text-sm font-semibold text-ink hover:border-navy/35">
              <Mail aria-hidden className="size-4 shrink-0" /> <span className="truncate">{p.email}</span>
            </a>
          )}
        </div>
      )}
    </div>
  );
}
