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
  url: string;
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

/** Every accepted photo the signed-in person may see, oldest first. */
export async function loadGallery(db: SupabaseClient): Promise<GalleryPhoto[]> {
  const { data, error } = await db.rpc("gallery_feed");
  if (error || !Array.isArray(data)) return [];
  const rows = data as { id: string; path: string; width: number | null; height: number | null; caption: string | null; credit: string; captured_by?: string | null; mine: boolean }[];
  const urls = await signGallery(db, rows.map((r) => r.path));
  return rows.flatMap((r) => {
    const url = urls.get(r.path);
    return url ? [{ id: r.id, url, width: r.width, height: r.height, caption: r.caption, credit: r.credit, capturedBy: r.captured_by ?? null, mine: r.mine }] : [];
  });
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
  const urls = await signGallery(db, rows.map((r) => r.path), PUBLIC_TTL);
  return rows.flatMap((r) => {
    const url = urls.get(r.path);
    return url ? [{ id: r.id, url, width: r.width, height: r.height, caption: r.caption, credit: r.credit, capturedBy: r.captured_by ?? null, mine: false }] : [];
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
