import "server-only";
import type { NextRequest } from "next/server";
import { createPublicClient, createSessionClient } from "@/lib/supabase/server";
import { cleanReferrer, visitFrom } from "./request";

export type ContentEvent =
  | { item: "booklet"; action: "view" | "download"; page?: undefined; serial?: undefined }
  | { item: "booklet"; action: "page"; page: number; serial?: undefined }
  | { item: "certificate"; action: "view" | "download" | "print" | "copy" | "linkedin" | "verify"; serial: string; page?: undefined };

const BOOKLET = new Set(["view", "page", "download"]);
const CERTIFICATE = new Set(["view", "download", "print", "copy", "linkedin", "verify"]);

/** A tracked event from untrusted input, or null if it isn't one. */
export function parseContentEvent(body: unknown): ContentEvent | null {
  if (!body || typeof body !== "object") return null;
  const { item, action, page, serial } = body as Record<string, unknown>;
  if (item === "booklet" && typeof action === "string" && BOOKLET.has(action)) {
    if (action === "page") return Number.isInteger(page) && (page as number) >= 1 && (page as number) <= 999 ? { item, action, page: page as number } : null;
    return { item, action: action as "view" | "download" };
  }
  if (item === "certificate" && typeof action === "string" && CERTIFICATE.has(action) && typeof serial === "string" && /^[A-Z0-9-]{10,30}$/i.test(serial))
    return { item, action: action as Extract<ContentEvent, { item: "certificate" }>["action"], serial: serial.toUpperCase() };
  return null;
}

/**
 * Records one booklet or certificate event for the Release metrics page (see
 * public.record_content_event). Runs as the signed-in person, so their own
 * certificate is recognised as theirs; never throws or holds up the response
 * for long.
 */
export async function recordContentEvent(req: NextRequest, e: ContentEvent, referrer?: unknown) {
  const visit = visitFrom(req);
  if (!visit) return;
  try {
    const db = visit.p_signed_in ? await createSessionClient() : createPublicClient();
    if (!db) return;
    await db.rpc("record_content_event", {
      p_item: e.item,
      p_action: e.action,
      p_serial: e.serial ?? null,
      p_page: e.page ?? null,
      p_referrer: cleanReferrer(referrer, req.headers.get("host")),
      ...visit,
    });
  } catch {
    // Metrics never get in the way.
  }
}
