import "server-only";
import { cache } from "react";
import type { requireUser } from "@/lib/auth";
import { createPublicClient } from "@/lib/supabase/server";
import { getGallery } from "@/lib/data/content";

type SupabaseClient = Awaited<ReturnType<typeof requireUser>>["db"];
type AnyClient = Pick<SupabaseClient, "storage">;

/** The gallery folder is private; pages show photos through links that last two hours. */
const TTL = 2 * 60 * 60;
/**
 * Links on the public Gallery page last a day. The page is rebuilt every few
 * minutes (and straight away when a photo is taken down), so a link is never
 * near the end of its life when someone opens it.
 */
const PUBLIC_TTL = 24 * 60 * 60;

export type GalleryPhoto = {
  id: string;
  /** The photo at screen size (longest side 1600px), for the slideshow. */
  url: string;
  /** A small version (longest side 320px), for thumbnails, the blurred background and the placeholder while loading. */
  thumbUrl: string;
  /**
   * The full-size photo, for downloading with the INSPIRE logo added. Null
   * when it can't be downloaded: an official photo the committee hasn't
   * marked "Allow download".
   */
  downloadUrl: string | null;
  width: number | null;
  height: number | null;
  caption: string | null;
  credit: string;
  /** Who took it, when that isn't the person who shared it. */
  capturedBy: string | null;
  mine: boolean;
};

export type MyUpload = {
  id: string;
  url: string | null;
  caption: string | null;
  status: "pending" | "accepted" | "rejected";
  note: string | null;
  createdAt: string;
};

/** Short-lived links for gallery files, keyed by path. Storage rules decide who may open each one. */
export async function signGallery(db: AnyClient, paths: string[], ttl = TTL) {
  const unique = [...new Set(paths)];
  const out = new Map<string, string>();
  // Signed in batches so a large gallery doesn't make one huge request.
  for (let i = 0; i < unique.length; i += 200) {
    const { data } = await db.storage.from("gallery").createSignedUrls(unique.slice(i, i + 200), ttl);
    for (const d of data ?? []) if (d.path && d.signedUrl) out.set(d.path, d.signedUrl);
  }
  return out;
}

/** Longest side of the photo the slideshow shows: sharp on a big screen, a fraction of the original's weight. */
const DISPLAY_SIDE = 1600;
const THUMB_SIDE = 320;
/** How many links are made at once. Resized links have to be made one at a time. */
const SIGN_AT_ONCE = 16;

type Sized = { url: string; thumbUrl: string; downloadUrl: string };

/** The size to ask for: the photo's own shape, its longest side at most `side`. */
function fit(r: { width: number | null; height: number | null }, side: number) {
  if (!r.width || !r.height) return { width: side };
  const scale = Math.min(1, side / Math.max(r.width, r.height));
  return { width: Math.round(r.width * scale), height: Math.round(r.height * scale) };
}
const REUSE = new Map<string, Sized & { until: number }>();

/**
 * Links to each photo resized by the storage service: one at screen size and
 * a small square thumbnail. The originals (around 1MB each) were being sent
 * for every thumbnail, which is what made the gallery slow. If resizing
 * isn't available, the original is used for both.
 */
async function signSized(db: AnyClient, rows: { path: string; width: number | null; height: number | null }[], ttl: number, reuse = false) {
  const out = new Map<string, Sized>();
  const now = Date.now();
  // Public links are reused while they have more than half their life left,
  // so the same photo keeps the same address and browsers can keep it cached.
  const fresh = (p: string) => {
    const hit = reuse ? REUSE.get(p) : undefined;
    return hit && hit.until - now > (ttl * 1000) / 2 ? hit : undefined;
  };
  for (const r of rows) {
    const hit = fresh(r.path);
    if (hit) out.set(r.path, hit);
  }
  const todo = rows.filter((r) => !out.has(r.path));
  if (!todo.length) return out;
  const bucket = db.storage.from("gallery");
  const originals = await signGallery(db, todo.map((r) => r.path), ttl);
  const queue = [...new Map(todo.map((r) => [r.path, r])).values()];
  const work = async () => {
    for (let r = queue.shift(); r; r = queue.shift()) {
      const original = originals.get(r.path);
      if (!original) continue;
      const [big, small] = await Promise.all([
        bucket.createSignedUrl(r.path, ttl, { transform: { ...fit(r, DISPLAY_SIDE), resize: "contain", quality: 78 } }),
        bucket.createSignedUrl(r.path, ttl, { transform: { ...fit(r, THUMB_SIDE), resize: "contain", quality: 70 } }),
      ]);
      const sized = { url: big.data?.signedUrl ?? original, thumbUrl: small.data?.signedUrl ?? original, downloadUrl: original };
      out.set(r.path, sized);
      if (reuse && big.data && small.data) REUSE.set(r.path, { ...sized, until: now + ttl * 1000 });
    }
  };
  await Promise.all(Array.from({ length: Math.min(SIGN_AT_ONCE, queue.length) }, work));
  return out;
}

/**
 * Every accepted photo the signed-in person may see, oldest first. With
 * `latest`, only the newest few are signed and returned, plus how many there
 * are in all (My Hub shows three and a count, so it needn't sign them all).
 *
 * Links are shared between visitors while they stay fresh: the feed holds
 * only accepted photos, which are on the public gallery anyway, and signing
 * every photo three times for every visit is what overloaded the database.
 */
export async function loadGallery(db: SupabaseClient, latest?: number): Promise<GalleryPhoto[] & { total?: number }> {
  const { data, error } = await db.rpc("gallery_feed");
  if (error || !Array.isArray(data)) return Object.assign([], { total: 0 });
  const all = data as { id: string; path: string; width: number | null; height: number | null; caption: string | null; credit: string; captured_by?: string | null; mine: boolean }[];
  const rows = latest ? all.slice(-latest) : all;
  const urls = await signSized(db, rows, TTL, true);
  const photos = rows.flatMap((r) => {
    const sized = urls.get(r.path);
    return sized ? [{ id: r.id, ...sized, width: r.width, height: r.height, caption: r.caption, credit: r.credit, capturedBy: r.captured_by ?? null, mine: r.mine }] : [];
  });
  return Object.assign(photos, { total: all.length });
}

/**
 * Every accepted photo, for anyone: no account needed. Who shared each one is
 * a first name and last initial. Empty if the database can't be reached.
 */
export const loadPublicGallery = cache(async (): Promise<GalleryPhoto[]> => {
  const db = createPublicClient();
  if (!db) return [];
  const { data, error } = await db.rpc("gallery_public_feed");
  if (error || !Array.isArray(data)) {
    if (error) console.error("[public gallery]", error.message);
    return [];
  }
  const rows = data as { id: string; path: string; width: number | null; height: number | null; caption: string | null; credit: string; captured_by?: string | null }[];
  const urls = await signSized(db, rows, PUBLIC_TTL, true);
  return rows.flatMap((r) => {
    const sized = urls.get(r.path);
    return sized ? [{ id: r.id, ...sized, width: r.width, height: r.height, caption: r.caption, credit: r.credit, capturedBy: r.captured_by ?? null, mine: false }] : [];
  });
});

/**
 * Every public photo from one year: the committee's official photos, then the
 * ones delegates added and the committee accepted. Used by the Gallery page
 * and the preview on the homepage.
 */
export async function loadPublicPhotos(year: number): Promise<GalleryPhoto[]> {
  const [official, shared] = await Promise.all([getGallery(), loadPublicGallery()]);
  return [
    ...official
      .filter((p) => p.kind === "image" && p.year === year)
      .map((p) => ({
        id: `official-${p.id}`,
        url: p.url,
        thumbUrl: p.thumbnailUrl ?? p.url,
        downloadUrl: p.downloadable ? p.url : null,
        width: p.width || null,
        height: p.height || null,
        caption: p.caption || p.alt || null,
        credit: p.credit || "the INSPIRE committee",
        capturedBy: null,
        mine: false,
      })),
    ...shared,
  ];
}

/** The photos someone has added themselves, newest first, with where each one is up to. */
export async function loadMyUploads(db: SupabaseClient, userId: string): Promise<MyUpload[]> {
  const { data } = await db
    .from("gallery_photos")
    .select("id, path, caption, status, review_note, created_at")
    .eq("uploaded_by", userId)
    .order("created_at", { ascending: false })
    .limit(100);
  const rows = data ?? [];
  const urls = await signGallery(db, rows.map((r) => r.path as string));
  return rows.map((r) => ({
    id: r.id as string,
    url: urls.get(r.path as string) ?? null,
    caption: (r.caption as string | null) ?? null,
    status: r.status as MyUpload["status"],
    note: (r.review_note as string | null) ?? null,
    createdAt: r.created_at as string,
  }));
}
