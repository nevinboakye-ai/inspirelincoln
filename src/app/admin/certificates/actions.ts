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
  holder: z.string().regex(/^(u|n):.+/).max(200),
  include: z.boolean().nullable(),
  note: z.string().trim().max(200).optional().default(""),
  name: z.string().trim().max(80).optional().default(""),
  positions: z.array(z.string().trim().min(1).max(60)).max(4).nullable().optional().default(null),
});

/**
 * Changes one person's certificate by hand: issues it even though they
 * weren't checked in (true), holds it back (false) or goes by the usual rule
 * (null); and sets the name printed for someone without an account, and the
 * committee positions printed.
 */
export async function setCertificateOverride(input: { holder: string; include: boolean | null; note?: string; name?: string; positions?: string[] | null }): Promise<CertActionResult> {
  const { db } = await requireAccess("manage_certificates", "/admin/certificates");
  const v = overrideSchema.safeParse(input);
  if (!v.success) return { ok: false, error: "Please keep the note under 200 characters, the name under 80, and up to four positions of 60 characters each." };
  const { error } = await db.rpc("set_certificate_override", {
    p_holder: v.data.holder,
    p_include: v.data.include,
    p_note: v.data.note,
    p_name: v.data.name || null,
    p_positions: v.data.positions && v.data.positions.length ? v.data.positions : null,
  });
  if (error) {
    if (/INVALID_NAME/.test(error.message)) return { ok: false, error: "Please enter a name of 2 to 80 letters (spaces, hyphens, apostrophes and full stops are fine)." };
    if (/INVALID_POSITIONS/.test(error.message)) return { ok: false, error: "Up to four positions, each under 60 characters." };
    return failure(error.message);
  }
  refresh();
  return { ok: true };
}
