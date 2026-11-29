"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireAccess } from "@/lib/auth";
import { AWARDS, CITATION_MAX } from "@/lib/awards";

const PATH = "/admin/presenters";

const schema = z.object({
  presenter_id: z.string().uuid(),
  kind: z.enum(["oral", "poster"]),
  status: z.enum(["presented", "no_show"]),
  award: z.enum(AWARDS as [string, ...string[]]).or(z.literal("")).optional(),
  citation: z.string().trim().max(CITATION_MAX).optional(),
});

function back(kind: string, query: string): never {
  redirect(`${PATH}?kind=${kind}&${query}`);
}

/**
 * Marks one presenter as having presented or not, and gives or takes away
 * their prize. Someone who didn't present can't win a prize, so marking
 * them as a no-show takes any prize away.
 */
export async function savePresenterOutcome(form: FormData) {
  const { db, profile } = await requireAccess("manage_judging", PATH);
  const parsed = schema.safeParse(Object.fromEntries(form));
  if (!parsed.success) back(String(form.get("kind")) === "poster" ? "poster" : "oral", "error=invalid");
  const { presenter_id, kind, status, citation } = parsed.data;
  const noShow = status === "no_show";
  const award = noShow ? null : parsed.data.award || null;
  const line = award ? citation || null : null;

  const { data: edition } = await db.from("editions").select("id").eq("is_current", true).maybeSingle();
  if (!edition) back(kind, "error=error");

  const { error } =
    !noShow && !award
      ? await db.from("presenter_outcomes").delete().eq("edition_id", edition.id).eq("user_id", presenter_id).eq("kind", kind)
      : await db.from("presenter_outcomes").upsert({
          edition_id: edition.id,
          user_id: presenter_id,
          kind,
          no_show: noShow,
          award,
          citation: line,
          updated_by: profile.id,
          updated_at: new Date().toISOString(),
        });

  revalidatePath(PATH);
  revalidatePath("/presenters");
  if (error) {
    const m = error.message ?? "";
    back(kind, `error=${m.includes("VIEW_AS") || m.includes("read-only") ? "view_as" : /presenter_outcomes/.test(m) && /exist|find/i.test(m) ? "needs_sql" : "error"}`);
  }
  back(kind, `saved=${noShow ? "no_show" : award ? "award" : "presented"}#p-${presenter_id}`);
}
