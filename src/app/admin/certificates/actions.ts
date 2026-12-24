"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireAccess } from "@/lib/auth";
import { missingMigration } from "@/lib/certificates/server";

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

const emailSchema = z.object({
  holder: z.string().regex(/^n:.+/).max(200),
  email: z.union([z.literal(""), z.string().trim().toLowerCase().email().max(254)]),
});

/**
 * Sets the email address for someone without an account (a speaker or
 * workshop lead known only from the website), so the certificate email
 * reaches them too. Blank clears it.
 */
export async function setCertificateEmail(input: { holder: string; email: string }): Promise<CertActionResult> {
  const { db } = await requireAccess("manage_certificates", "/admin/certificates");
  const v = emailSchema.safeParse({ holder: input.holder, email: input.email.trim() });
  if (!v.success) return { ok: false, error: "Please enter a valid email address, or leave it blank." };
  const { error } = await db.rpc("set_certificate_email", { p_holder: v.data.holder, p_email: v.data.email || null });
  if (error) {
    if (/INVALID_EMAIL/.test(error.message)) return { ok: false, error: "Please enter a valid email address, or leave it blank." };
    if (missingMigration(error))
      return { ok: false, error: "Run supabase/migrations/20270101000000_certificate_contact_email.sql in the Supabase SQL editor first." };
    return failure(error.message);
  }
  refresh();
  revalidatePath("/admin/email");
  return { ok: true };
}

const recognitionSchema = z.object({
  holder: z.string().regex(/^(u|n):.+/).max(200),
  text: z.union([z.literal(""), z.string().trim().min(20).max(400)]),
  email: z.union([z.literal(""), z.string().trim().min(20).max(1500)]),
});

/**
 * Special recognition for one person: the sentence their certificate says
 * (it becomes a Certificate of Recognition) and the paragraph of thanks
 * their email opens with. Both blank puts it back to the usual wording.
 */
export async function setCertificateRecognition(input: { holder: string; text: string; email: string }): Promise<CertActionResult> {
  const { db } = await requireAccess("manage_certificates", "/admin/certificates");
  const v = recognitionSchema.safeParse({ holder: input.holder, text: input.text.trim(), email: input.email.trim() });
  if (!v.success) return { ok: false, error: "Write 20 to 400 characters for the certificate and 20 to 1,500 for the email, or leave both blank." };
  const { error } = await db.rpc("set_certificate_recognition", { p_holder: v.data.holder, p_text: v.data.text || null, p_email: v.data.email || null });
  if (error) {
    if (/INVALID_RECOGNITION/.test(error.message)) return { ok: false, error: "Write 20 to 400 characters for the certificate and 20 to 1,500 for the email, or leave both blank." };
    if (missingMigration(error))
      return { ok: false, error: "Run supabase/migrations/20270104000000_certificate_recognition.sql in the Supabase SQL editor first." };
    return failure(error.message);
  }
  refresh();
  revalidatePath("/admin/email");
  return { ok: true };
}

/** Approves or declines a name someone asked to have printed on their certificate. */
export async function reviewCertificateName(input: { userId: string; approve: boolean }): Promise<CertActionResult> {
  const { db } = await requireAccess("manage_certificates", "/admin/certificates");
  if (!z.string().uuid().safeParse(input.userId).success) return { ok: false, error: "That request couldn't be found." };
  const { error } = await db.rpc("review_certificate_name", { p_user: input.userId, p_approve: Boolean(input.approve) });
  if (error) {
    if (/NO_REQUEST/.test(error.message)) {
      refresh();
      return { ok: false, error: "That request has already been dealt with, or was withdrawn." };
    }
    if (missingMigration(error)) return { ok: false, error: "Run supabase/migrations/20270106000000_certificate_name_requests.sql in the Supabase SQL editor first." };
    return failure(error.message);
  }
  refresh();
  revalidatePath("/admin/email");
  return { ok: true };
}
