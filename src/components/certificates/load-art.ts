"use client";

/**
 * Fetches a certificate drawing and makes it self-contained, so the browser
 * can show it as an image or paint it onto the 3D certificate. The fonts
 * come once from /certificates/fonts.css and are reused for every drawing.
 */
export type Layer = "colour" | "foil" | "back";
/**
 * Where it comes from: the holder's (or the committee's) own copy, or the
 * public copy on the check page, which says "Verified copy" across it.
 */
export type ArtSource = "owner" | "verify";

const FONTS_URL = "/certificates/fonts.css?v=2026-12-v7";
let fonts: Promise<string> | null = null;
const loadFonts = () =>
  (fonts ??= fetch(FONTS_URL, { cache: "force-cache" })
    .then((r) => (r.ok ? r.text() : Promise.reject(new Error(`fonts ${r.status}`))))
    .catch((e) => {
      fonts = null;
      throw e;
    }));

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
  const p = Promise.all([
    fetch(url, { credentials: "same-origin" }).then((r) =>
      r.ok ? r.text() : Promise.reject(new Error(`certificate ${r.status}`)),
    ),
    loadFonts(),
  ]).then(([svg, css]) => {
    // Put the fonts straight after the opening <svg> tag.
    const at = svg.indexOf(">") + 1;
    const full = `${svg.slice(0, at)}<style>${css}</style>${svg.slice(at)}`;
    return URL.createObjectURL(new Blob([full], { type: "image/svg+xml" }));
  });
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
