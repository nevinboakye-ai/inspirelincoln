"use server";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth";
import { COMMENT_MAX } from "@/lib/post-conference/photos";

export type SocialResult = { ok: boolean; error?: string; signedOut?: boolean; likes?: number; id?: string };

const VIEW_AS = "You're viewing as someone else, so changes are switched off.";
const SIGNED_OUT: SocialResult = { ok: false, signedOut: true, error: "Log in to like and comment on photos." };

const COMMENT_ERRORS: Record<string, string> = {
  signed_out: "Your session has expired. Please log in again.",
  not_allowed: "Only approved INSPIRE accounts can comment on photos.",
  length: `Comments can be up to ${COMMENT_MAX} characters.`,
  missing: "That photo has been taken down.",
  too_many: "You've left a lot of comments in the last hour. Please try again a little later.",
};

/** Likes or unlikes a gallery photo. Needs an approved INSPIRE account. */
export async function likePhoto(id: string, on: boolean): Promise<SocialResult> {
  const current = await getCurrentUser();
  if (!current) return SIGNED_OUT;
  if (!z.uuid().safeParse(id).success) return { ok: false, error: "That photo couldn't be found." };
  const { data, error } = await current.db.rpc("gallery_like", { p_photo: id, p_on: on });
  if (error) return { ok: false, error: /VIEW_AS/.test(error.message) ? VIEW_AS : "We couldn't save that. Please try again." };
  if (typeof data !== "number" || data < 0) return { ok: false, error: "Only approved INSPIRE accounts can like photos." };
  return { ok: true, likes: data };
}

/** Adds a comment to a gallery photo. Needs an approved INSPIRE account. */
export async function addComment(id: string, body: string): Promise<SocialResult> {
  const current = await getCurrentUser();
  if (!current) return SIGNED_OUT;
  const v = z.object({ id: z.uuid(), body: z.string().trim().min(1).max(COMMENT_MAX) }).safeParse({ id, body });
  if (!v.success) return { ok: false, error: `Write a comment of up to ${COMMENT_MAX} characters.` };
  const { data, error } = await current.db.rpc("gallery_comment_add", { p_photo: v.data.id, p_body: v.data.body });
  if (error) return { ok: false, error: /VIEW_AS/.test(error.message) ? VIEW_AS : "We couldn't post that. Please try again." };
  const r = (data ?? {}) as { id?: string; error?: string };
  if (r.error || !r.id) return { ok: false, error: COMMENT_ERRORS[r.error ?? ""] ?? "We couldn't post that. Please try again." };
  return { ok: true, id: r.id };
}

/** Deletes a comment: your own, or any if you moderate the gallery. */
export async function deleteComment(id: string): Promise<SocialResult> {
  const current = await getCurrentUser();
  if (!current) return SIGNED_OUT;
  if (!z.uuid().safeParse(id).success) return { ok: false, error: "That comment couldn't be found." };
  const { data, error } = await current.db.rpc("gallery_comment_delete", { p_id: id });
  if (error) return { ok: false, error: /VIEW_AS/.test(error.message) ? VIEW_AS : "We couldn't delete that. Please try again." };
  return data === true ? { ok: true } : { ok: false, error: "That comment has already gone." };
}
