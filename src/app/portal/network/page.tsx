
import type { Metadata } from "next";
import { createHash } from "node:crypto";
import { redirect } from "next/navigation";
import { setNetworkOpen } from "@/app/portal/actions";
import { requireUser } from "@/lib/auth";
import { signAvatars } from "@/lib/avatar";
import { getLogoMap } from "@/lib/university-logos-server";
import { getSwitches } from "@/lib/switches";
import { Notice } from "@/components/ui/notice";
import { CreateAccountButton } from "@/components/admin/create-account";
import {
  NetworkCardForm,
  NetworkDirectory,
  type Delegate,
} from "@/components/portal/network";
import {
  NetworkIntro,
  YourCardPanel,
} from "@/components/portal/network-panels";
import type {
  ManagedPerson,
  ManageRights,
} from "@/components/admin/manage-person";
import { isStaffOnly, submissionKindsFor } from "@/lib/accounts";
import { getConferenceBundle } from "@/lib/data/content";
import { speakerRoles } from "@/lib/speaker-roles";
import { withProfessionals } from "@/lib/network-professionals";

export const metadata: Metadata = {
  title: "Delegate network",
};

export const dynamic = "force-dynamic";

export default async function NetworkPage() {
  const { profile, db } = await requireUser("/portal/network");
  // Speakers, workshop leads and judges are on the network too, and can see it.
  const professional = isStaffOnly(profile.accountType, profile.extraTypes);

  const owner = profile.access.owner;
  const staff = profile.access.exec || profile.access.owner;

  const open =
    profile.accountStatus === "approved" ||
    profile.siteRole === "admin" ||
    staff;

  // Fetch switches, directory, logos, and messaging contacts concurrently.
  const [switches, { data, error }, logos, { data: contacts }, bundle, { data: links }] =
    await Promise.all([
      getSwitches(),

      open
        ? db.rpc("network_directory")
        : Promise.resolve({ data: null, error: null }),

      getLogoMap(),

      open
        ? db.rpc("dm_contacts")
        : Promise.resolve({ data: null }),

      // The Speakers page, so every professional is on the network.
      open ? getConferenceBundle() : Promise.resolve(null),

      open
        ? db.from("speakers").select("id, profile_id").eq("published", true)
        : Promise.resolve({ data: null }),
    ]);

  // The network remains hidden until enabled by the owner.
  const live = switches.network_open;

  if (!live && !owner) {
    redirect("/portal");
  }

  const listed = (data ?? []) as Delegate[];

  // Sign delegate avatar URLs.
  const photos = await signAvatars(
    db,
    listed.map((p) => p.avatar_path)
  );

  for (const p of listed) {
    p.avatar_url = p.avatar_path
      ? (photos.get(p.avatar_path) ?? null)
      : null;
  }

  // Add the speakers, workshop leads, supporting staff and judges.
  const linkedTo = new Map(
    ((links ?? []) as { id: string; profile_id: string | null }[]).map((l) => [l.id, l.profile_id])
  );
  const people: Delegate[] = bundle && !error
    ? withProfessionals(
        listed,
        bundle.speakers.map((s) => ({ ...s, profileId: linkedTo.get(s.id) ?? null })),
        speakerRoles(bundle.speakers, bundle.sessions, bundle.workshops)
      )
    : listed;

  // Direct messaging permissions.
  // The database determines which delegates can be messaged.
  const messageable = (
    (contacts ?? []) as { id: string }[]
  ).map((c) => c.id);

  // Committee management permissions.
  const can = (c: keyof typeof profile.access.can) =>
    owner || profile.access.can[c];

  const rights: ManageRights = {
    rename: can("review_accounts"),
    request: can("review_accounts") || can("send_email"),
    remove: can("remove_accounts"),
    accountPage: can("review_accounts"),
    accessPage: owner,
  };

  let manage:
    | {
        rights: ManageRights;
        people: Record<string, ManagedPerson>;
      }
    | undefined;

  if (Object.values(rights).some(Boolean)) {
    // Find roster entries for delegates who have not joined.
    const roster =
      people.some((p) => !p.joined && p.id.startsWith("selected:")) &&
      can("review_accounts")
        ? (
            (
              await db
                .from("delegate_roster")
                .select("id, email")
            ).data ?? []
          )
        : [];

    const byHash = new Map(
      roster.map((r) => [
        `selected:${createHash("md5")
          .update(r.email)
          .digest("hex")}`,
        r.id as string,
      ])
    );

    const entries: [string, ManagedPerson][] = [];

    for (const p of people) {
      if (p.id === profile.id) continue;

      const kinds = submissionKindsFor(
        p.roles?.length ? p.roles : [p.account_type]
      );

      const presents =
        kinds.length === 2
          ? "both"
          : (kinds[0] ?? null);

      const id = p.joined
        ? p.id
        : byHash.get(p.id);

      if (!id) continue;

      entries.push([
        p.id,
        {
          kind: p.joined ? "account" : "list",
          id,
          name: p.full_name,
          institution: p.institution,
          yearOfStudy: p.year_of_study,
          presents,
        },
      ]);
    }

    manage = {
      rights,
      people: Object.fromEntries(entries),
    };
  }

  return (
    <div className="space-y-5 sm:space-y-6">
      <NetworkIntro canMessage={messageable.length > 0} />

      {(owner || profile.access.can.review_accounts) && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-navy/10 bg-white px-5 py-4">
          <p className="min-w-0 flex-1 text-sm text-slate-700">
            <strong className="text-ink">Add someone.</strong> Create a delegate, presenter, speaker, judge or committee account. It&apos;s approved straight away and shows here once they&apos;ve logged in.
          </p>
          <CreateAccountButton canLead={profile.access.leadership} className="w-full sm:w-auto" />
        </div>
      )}

      {owner && (
        <form
          action={setNetworkOpen}
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-gold/40 bg-gold/10 px-5 py-4"
        >
          <p className="text-sm text-ink">
            {live ? (
              <>
                <strong>The network is open.</strong>{" "}
                Every confirmed delegate can see it.
              </>
            ) : (
              <>
                <strong>Only you can see this.</strong>{" "}
                It is hidden from everyone else, and not in
                their menu, until you open it.
              </>
            )}
          </p>

          {!live && (
            <input
              type="hidden"
              name="open"
              value="on"
            />
          )}

          <button
            className={
              live
                ? "min-h-11 rounded-[3px] border border-navy/20 bg-white px-4 text-sm font-semibold text-ink"
                : "min-h-11 rounded-[3px] bg-navy px-4 text-sm font-semibold text-paper"
            }
          >
            {live ? "Close it again" : "Open to delegates"}
          </button>
        </form>
      )}

      {!open ? (
        <Notice title="The network opens when your place is confirmed">
          Once the committee confirms your account
          you&apos;ll be able to see other delegates here
          and add your own card.
        </Notice>
      ) : (
        <>
          <YourCardPanel
            hasBio={Boolean(profile.bio?.trim())}
          >
            <NetworkCardForm
              profile={{
                bio: profile.bio,
                linkedinUrl: profile.linkedinUrl,
                instagram: profile.instagram,
                networkShowEmail: profile.networkShowEmail,
                email: profile.email,
                professional,
                publicOralListed: [profile.accountType, ...profile.extraTypes].some((t) => t === "oral_presenter" || t === "poster_presenter" || t === "oral_waitlist") ? profile.publicOralListed : undefined,
              }}
            />
          </YourCardPanel>

          {error ? (
            <Notice tone="warning">
              The network isn&apos;t available just now.
              Please try again later.
            </Notice>
          ) : (
            <NetworkDirectory
              people={people}
              me={profile.id}
              logos={logos}
              messageable={messageable}
              manage={manage}
            />
          )}
        </>
      )}
    </div>
  );
}
