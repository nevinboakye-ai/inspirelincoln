"use server";
import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/auth";

export type NameResult = { ok: boolean; name?: string | null; error?: string };

/**
 * The name printed on their certificates. Blank goes back to the name on
 * their account. The database checks it (letters, spaces, hyphens and
 * apostrophes, 2 to 80 characters).
 */
export async function saveCertificateName(raw: string): Promise<NameResult> {
  const { db } = await requireUser("/portal/certificates");
  const name = String(raw ?? "").replace(/\s+/g, " ").trim().slice(0, 80);
  const { data, error } = await db.rpc("set_my_certificate_name", { p_name: name || null });
  if (error) {
    if (/VIEW_AS|read.only/i.test(`${error.code} ${error.message}`)) return { ok: false, error: "You're viewing as someone else, so nothing is saved." };
    if (/INVALID_NAME/.test(error.message)) return { ok: false, error: "Use letters, spaces, hyphens and apostrophes only, between 2 and 80 characters." };
    console.error("[certificates] name", error.message);
    return { ok: false, error: "That didn't save. Please try again." };
  }
  revalidatePath("/portal/certificates");
  return { ok: true, name: (data as string | null) ?? null };
}
