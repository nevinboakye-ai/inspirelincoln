"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireAccess } from "@/lib/auth";

export type CertActionResult = { ok: boolean; error?: string };

const VIEW_AS = "You're viewing as someone else, so changes are switched off.";

function refresh() {
  revalidatePath("/admin/certificates");
  revalidatePath("/portal/certificates");
  revalidatePath("/portal");
  revalidatePath("/admin/platform");
}

function failure(message: string): CertActionResult {
  if (/VIEW_AS|read.only/i.test(message)) return { ok: false, error: VIEW_AS };
  if (/NOT_ALLOWED/.test(message)) return { ok: false, error: "You don't have permission to manage certificates." };
  console.error("[certificates]", message);
  return { ok: false, error: "That couldn't be saved. Please try again." };
}

/** Releases everyone's certificates (or takes them back down). */
export async function setCertificatesReleased(on: boolean): Promise<CertActionResult> {
  const { db } = await requireAccess("manage_certificates", "/admin/certificates");
  const { error } = await db.rpc("set_certificates_released", { p_on: Boolean(on) });
  if (error) return failure(error.message);
  refresh();
  return { ok: true };
}

const overrideSchema = z.object({
  userId: z.uuid(),
  include: z.boolean().nullable(),
  note: z.string().trim().max(200).optional().default(""),
});

/**
 * Issues someone's certificates even though they weren't checked in (true),
 * holds them back (false), or goes back to the check-in record (null).
 */
export async function setCertificateOverride(input: { userId: string; include: boolean | null; note?: string }): Promise<CertActionResult> {
  const { db } = await requireAccess("manage_certificates", "/admin/certificates");
  const v = overrideSchema.safeParse(input);
  if (!v.success) return { ok: false, error: "Please keep the note under 200 characters." };
  const { error } = await db.rpc("set_certificate_override", { p_user: v.data.userId, p_include: v.data.include, p_note: v.data.note });
  if (error) return failure(error.message);
  refresh();
  return { ok: true };
}
