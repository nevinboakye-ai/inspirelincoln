import type { NextRequest } from "next/server";

/** Crawlers, link previews and monitors: never counted. */
export const BOT = /bot|crawl|spider|slurp|preview|facebookexternalhit|embedly|headless|lighthouse|pingdom|monitor|curl|wget|python|axios|node-fetch|vercel/i;

export function deviceOf(ua: string): "mobile" | "tablet" | "desktop" {
  if (/ipad|tablet|kindle|silk|playbook|(android(?!.*mobile))/i.test(ua)) return "tablet";
  if (/mobi|iphone|ipod|android|blackberry|opera mini|iemobile/i.test(ua)) return "mobile";
  return "desktop";
}

/** A host name from the referrer, if it's another website; null otherwise. */
export function cleanReferrer(raw: unknown, ownHost?: string | null): string | null {
  if (typeof raw !== "string" || !raw) return null;
  let host = raw;
  if (/^https?:\/\//i.test(raw)) {
    try {
      host = new URL(raw).host;
    } catch {
      return null;
    }
  }
  if (!/^[a-z0-9.-]{1,200}(:\d+)?$/i.test(host)) return null;
  host = host.replace(/^www\./i, "").toLowerCase();
  if (ownHost && host === ownHost.replace(/^www\./i, "").toLowerCase()) return null;
  return host;
}

/**
 * What every metric needs from a request, or null when it shouldn't be
 * counted: bots, and browsers asking not to be tracked (Do Not Track or
 * Global Privacy Control). The IP address and browser are only used, with a
 * salt that changes daily, to make a one-way visitor hash in the database.
 */
export function visitFrom(req: NextRequest) {
  const ua = req.headers.get("user-agent") ?? "";
  if (!ua || BOT.test(ua)) return null;
  if (req.headers.get("sec-gpc") === "1" || req.headers.get("dnt") === "1") return null;
  const ip = (req.headers.get("x-forwarded-for") ?? "").split(",")[0].trim() || req.headers.get("x-real-ip") || "";
  const country = req.headers.get("x-vercel-ip-country");
  return {
    p_device: deviceOf(ua),
    p_country: country && /^[A-Z]{2}$/.test(country) ? country : null,
    p_ident: `${ip}|${ua}`,
    p_signed_in: req.cookies.getAll().some((c) => /^sb-.+-auth-token(\.\d+)?$/.test(c.name)),
  };
}
