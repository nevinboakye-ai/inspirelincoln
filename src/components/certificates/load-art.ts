"use client";

/**
 * Fetches a certificate drawing for the browser to show as an image or paint
 * onto the 3D certificate. Every letter in it is already a shape, so it needs
 * no fonts: the names and wording are there the moment it is decoded, never
 * a frame later.
 */
export type Layer = "colour" | "foil" | "back";
/**
 * Where it comes from: the holder's (or the committee's) own copy, or the
 * public copy on the check page, which says "Verified copy" across it.
 */
export type ArtSource = "owner" | "verify";

const art = new Map<string, Promise<string>>();

/** An object URL for the drawing, kept for the life of the page. */
export function certificateArtUrl(serial: string, layer: Layer = "colour", source: ArtSource = "owner"): Promise<string> {
  const base = source === "verify" ? "/verify" : "/certificates";
  return artFrom(`${base}/${encodeURIComponent(serial)}/svg${layer === "colour" ? "" : `?layer=${layer}`}`);
}

function artFrom(url: string): Promise<string> {
  const key = url;
  const hit = art.get(key);
  if (hit) return hit;
  const p = fetch(url, { credentials: "same-origin" })
    .then((r) => (r.ok ? r.blob() : Promise.reject(new Error(`certificate ${r.status}`))))
    .then((b) => URL.createObjectURL(new Blob([b], { type: "image/svg+xml" })));
  p.catch(() => art.delete(key));
  art.set(key, p);
  return p;
}

/** Loads a drawing as a decoded image, ready to paint. */
export async function certificateImage(serial: string, layer: Layer = "colour", source: ArtSource = "owner"): Promise<HTMLImageElement> {
  const url = await certificateArtUrl(serial, layer, source);
  const img = new Image();
  img.decoding = "async";
  img.src = url;
  await img.decode();
  return img;
}
