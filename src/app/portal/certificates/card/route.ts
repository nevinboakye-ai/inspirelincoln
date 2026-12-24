import fs from "node:fs/promises";
import path from "node:path";
import { createHash } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { getMyDelegateCard, type DelegateCard } from "@/lib/delegate-card/server";
import { renderDelegateCardBack, renderDelegateCardFront, type CardImages } from "@/lib/delegate-card/render";
import { SUPABASE_URL } from "@/lib/supabase/env";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/** Bump when the card's drawing changes, so browsers fetch it again. */
const CARD_VERSION = "2026-12-v2";

const PUBLIC = path.join(process.cwd(), "public");

const dataUri = (b: Buffer, type: string) => `data:${type};base64,${b.toString("base64")}`;

function typeOf(b: Buffer, hint = "") {
  if (b[0] === 0x89 && b[1] === 0x50) return "image/png";
  if (b[0] === 0xff && b[1] === 0xd8) return "image/jpeg";
  if (b.subarray(0, 4).toString() === "RIFF") return "image/webp";
  if (/svg/.test(hint) || /<svg/i.test(b.subarray(0, 512).toString())) return "image/svg+xml";
  return null;
}

/** A logo's width and height, from a PNG header or an SVG's view box. */
function sizeOf(b: Buffer, type: string) {
  if (type === "image/png") return { w: b.readUInt32BE(16), h: b.readUInt32BE(20) };
  if (type === "image/svg+xml") {
    const vb = /viewBox="[-\d.]+[\s,]+[-\d.]+[\s,]+([\d.]+)[\s,]+([\d.]+)"/.exec(b.toString("utf8"));
    if (vb) return { w: Number(vb[1]), h: Number(vb[2]) };
  }
  return { w: 1, h: 1 };
}

/** The university logo: one of ours from the site, or one the committee uploaded. Never a link anywhere else. */
async function loadLogo(src: string | null): Promise<CardImages["uniLogo"]> {
  if (!src) return null;
  try {
    let b: Buffer;
    if (src.startsWith("/")) {
      const file = path.join(PUBLIC, path.normalize(src));
      if (!file.startsWith(PUBLIC + path.sep)) return null;
      b = await fs.readFile(file);
    } else if (SUPABASE_URL && src.startsWith(`${SUPABASE_URL}/storage/`)) {
      const res = await fetch(src, { signal: AbortSignal.timeout(4000) });
      if (!res.ok) return null;
      b = Buffer.from(await res.arrayBuffer());
    } else return null;
    const type = typeOf(b, src);
    if (!type || type === "image/webp") return null;
    return { href: dataUri(b, type), ...sizeOf(b, type) };
  } catch {
    return null;
  }
}

type Db = NonNullable<Awaited<ReturnType<typeof getCurrentUser>>>["db"];

/**
 * Their profile photo's bytes, read through their own access: straight from
 * storage, or failing that through a short-lived signed link, the same way
 * the website shows it.
 */
async function loadPhoto(db: Db, avatarPath: string | null): Promise<Buffer | null> {
  if (!avatarPath) return null;
  try {
    const { data } = await db.storage.from("avatars").download(avatarPath);
    if (data) return Buffer.from(await data.arrayBuffer());
  } catch {}
  try {
    const { data } = await db.storage.from("avatars").createSignedUrl(avatarPath, 60);
    if (!data?.signedUrl) return null;
    const res = await fetch(data.signedUrl, { signal: AbortSignal.timeout(5000) });
    return res.ok ? Buffer.from(await res.arrayBuffer()) : null;
  } catch {
    return null;
  }
}

async function images(db: Db, card: DelegateCard): Promise<CardImages> {
  const [white, navy, photo, uniLogo] = await Promise.all([
    fs.readFile(path.join(PUBLIC, "brand", "conference-mark-white.png")),
    fs.readFile(path.join(PUBLIC, "brand", "conference-mark-navy.png")),
    loadPhoto(db, card.avatarPath),
    loadLogo(card.uniLogo),
  ]);
  const photoType = photo ? typeOf(photo) : null;
  return {
    markWhite: dataUri(white, "image/png"),
    markNavy: dataUri(navy, "image/png"),
    photo: photo && photoType && photoType !== "image/svg+xml" ? dataUri(photo, photoType) : null,
    uniLogo,
  };
}

/**
 * The signed-in person's own Delegate Card as an SVG, ?side=front or back,
 * for the 3D view and saved pictures on the certificate page; ?side=photo
 * gives their photo on its own, from this site, so the browser can paint it
 * onto the card itself (a picture inside an SVG isn't reliably drawn when
 * the SVG is copied onto a canvas). Only ever their own card: nothing in
 * the link chooses whose it is.
 */
export async function GET(req: NextRequest) {
  const current = await getCurrentUser();
  if (!current) return new NextResponse("Please sign in to see your Delegate Card", { status: 401 });
  const card = await getMyDelegateCard(current);
  if (!card) return new NextResponse("You don't have a Delegate Card", { status: 404 });
  const asked = req.nextUrl.searchParams.get("side");
  if (asked === "photo") {
    const photo = await loadPhoto(current.db, card.avatarPath);
    const type = photo ? typeOf(photo) : null;
    if (!photo || !type || type === "image/svg+xml") return new NextResponse("No photo", { status: 404 });
    return new NextResponse(new Uint8Array(photo), { headers: { "Content-Type": type, "Cache-Control": "private, max-age=300", "X-Robots-Tag": "noindex" } });
  }
  const side = asked === "back" ? "back" : "front";
  const etag = `"${createHash("sha256")
    .update(JSON.stringify([CARD_VERSION, side, card]))
    .digest("base64url")
    .slice(0, 24)}"`;
  const headers = { "Cache-Control": "private, no-cache", ETag: etag };
  if (req.headers.get("if-none-match") === etag) return new NextResponse(null, { status: 304, headers });
  const svg = side === "back" ? renderDelegateCardBack(card) : renderDelegateCardFront(card, await images(current.db, card), Boolean(card.avatarPath));
  return new NextResponse(svg, {
    headers: {
      ...headers,
      "Content-Type": "image/svg+xml; charset=utf-8",
      "X-Robots-Tag": "noindex",
      "Content-Security-Policy": "default-src 'none'; img-src data:; style-src 'unsafe-inline'",
    },
  });
}
