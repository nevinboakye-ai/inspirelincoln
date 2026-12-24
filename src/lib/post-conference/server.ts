import "server-only";
import { cache } from "react";
import type { Profile, requireUser } from "@/lib/auth";
import { cookies } from "next/headers";
import { getSwitches } from "@/lib/switches";

/** Set by "Skip for now" on the feedback form: My Hub opens without feedback on this device. */
export const FEEDBACK_SKIP_COOKIE = "inspire_feedback_skipped";

type SupabaseClient = Awaited<ReturnType<typeof requireUser>>["db"];

export type PostConference = {
  /** False until the post-conference setup file has been run. */
  ready: boolean;
  /** The "Post-conference hub" switch. */
  open: boolean;
  /** Shown the hub and the gallery in their menu. */
  member: boolean;
  /** Has given feedback this year. */
  done: boolean;
  /** Chose "Skip for now" on the feedback form, so My Hub opens without it. */
  skipped: boolean;
  /** Can use the post-conference hub: gave feedback or skipped it. */
  unlocked: boolean;
  /** Is shown the feedback form before My Hub until they send or skip it (see PostConferenceGate). */
  required: boolean;
  /** Moderates the gallery. */
  moderator: boolean;
};

/**
 * Where the signed-in person stands with the post-conference hub. Everyone
 * with an approved account is asked for feedback once it opens, and can
 * skip it ("Skip for now") and still use the hub. The site owner is
 * never held up by it (they need to see everything) but can still give it.
 */
export const getPostConference = cache(async (db: SupabaseClient, profile: Profile): Promise<PostConference> => {
  const switches = await getSwitches();
  const moderator = profile.access.owner || profile.access.can.moderate_gallery;
  const open = switches.post_conference;
  const member = profile.accountStatus === "approved" || profile.access.owner;
  const skipped = (await cookies()).has(FEEDBACK_SKIP_COOKIE);
  const none = { ready: false, open, member: false, done: false, skipped, unlocked: false, required: false, moderator };
  if (!open && !profile.access.owner) return none;
  const { data, error } = await db.rpc("gave_feedback");
  if (error) return { ...none, member: profile.access.owner };
  const done = data === true;
  return {
    ready: true,
    open,
    member: member && (open || profile.access.owner),
    done,
    skipped,
    unlocked: done || skipped,
    required: open && profile.accountStatus === "approved" && !profile.access.owner && !done && !skipped,
    moderator,
  };
});

import type { FeedbackWorkshop as FormWorkshop } from "@/lib/post-conference/feedback";

/**
 * The workshops people can rate in their feedback, with who led each one,
 * and the ones this person had a place in (ticked for them to start with).
 */
export const loadFeedbackWorkshops = cache(async (db: SupabaseClient, userId: string): Promise<{ workshops: FormWorkshop[]; mine: string[] }> => {
  const ed = (await db.from("editions").select("id").eq("is_current", true).maybeSingle()).data?.id as string | undefined;
  if (!ed) return { workshops: [], mine: [] };
  const [ws, places] = await Promise.all([
    db.from("workshops").select("id, number, title, facilitator").eq("edition_id", ed).eq("published", true).order("number"),
    db.from("workshop_allocations").select("workshop_id").eq("user_id", userId).eq("edition_id", ed),
  ]);
  const workshops = (ws.data ?? []).map((w) => ({ id: w.id as string, number: w.number as number, title: w.title as string, facilitator: (w.facilitator as string | null)?.trim() || null }));
  const ids = new Set(workshops.map((w) => w.id));
  return { workshops, mine: [...new Set((places.data ?? []).map((p) => p.workshop_id as string))].filter((id) => ids.has(id)) };
});
