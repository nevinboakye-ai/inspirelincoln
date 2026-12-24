"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireAccess } from "@/lib/auth";

/** Marks someone who'd like help with their own research as contacted, or not yet. */
export async function markResearchContacted(input: { userId: string; contacted: boolean }): Promise<{ ok: boolean; error?: string }> {
  const { db } = await requireAccess("view_feedback", "/admin/feedback");
  const v = z.object({ userId: z.uuid(), contacted: z.boolean() }).safeParse(input);
  if (!v.success) return { ok: false, error: "That couldn't be saved." };
  const { error } = await db.rpc("research_interest_mark", { p_user: v.data.userId, p_contacted: v.data.contacted });
  if (error) return { ok: false, error: /VIEW_AS/.test(error.message) ? "You're viewing as someone else, so changes are switched off." : "That couldn't be saved. Please try again." };
  revalidatePath("/admin/feedback");
  return { ok: true };
}

/** Puts a comment from someone happy to be quoted on the homepage, without their name, or takes it off. */
export async function setFeedbackQuote(input: { ref: string; field: "highlight_note" | "comments"; on: boolean }): Promise<{ ok: boolean; error?: string }> {
  const { db } = await requireAccess("view_feedback", "/admin/feedback");
  const v = z.object({ ref: z.string().regex(/^[0-9a-f]{32}$/), field: z.enum(["highlight_note", "comments"]), on: z.boolean() }).safeParse(input);
  if (!v.success) return { ok: false, error: "That couldn't be saved." };
  const { data, error } = await db.rpc("feedback_quote_set", { p_ref: v.data.ref, p_field: v.data.field, p_on: v.data.on });
  if (error) {
    if (error.code === "PGRST202") return { ok: false, error: "Run the latest database file (feedback quotes on the homepage) first." };
    return { ok: false, error: /VIEW_AS/.test(error.message) ? "You're viewing as someone else, so changes are switched off." : "That couldn't be saved. Please try again." };
  }
  if (data === "not_quotable") return { ok: false, error: "This person didn't say their comments can be quoted." };
  if (data !== "ok") return { ok: false, error: "That comment couldn't be found." };
  revalidatePath("/admin/feedback");
  revalidatePath("/");
  return { ok: true };
}
