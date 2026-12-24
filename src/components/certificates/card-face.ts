"use client";

/** The Delegate Card's drawing is 500 × 760 units (100 × 152 mm). */
export const CARD_UNITS = { w: 500, h: 760 };

type Face = { canvas: HTMLCanvasElement; seal: number[] | null };
const faces = new Map<string, Promise<Face>>();

/**
 * The Delegate Card's drawing as a canvas px wide, with the photo painted in
 * by the browser, and where its holographic seal sits ("cx cy r", in card
 * units). Kept for the life of the page.
 */
export function loadCardFace(side: "front" | "back", px: number): Promise<Face> {
  const key = `${side}-${px}`;
  const hit = faces.get(key);
  if (hit) return hit;
  const p = drawFace(side, px);
  p.catch(() => faces.delete(key));
  faces.set(key, p);
  return p;
}

async function drawFace(side: "front" | "back", px: number): Promise<Face> {
  const res = await fetch(`/portal/certificates/card?side=${side}`, { credentials: "same-origin" });
  if (!res.ok) throw new Error(`card ${res.status}`);
  const svg = await res.text();
  const url = URL.createObjectURL(new Blob([svg], { type: "image/svg+xml" }));
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const c = document.createElement("canvas");
    c.width = px;
    c.height = Math.round((px * CARD_UNITS.h) / CARD_UNITS.w);
    const g = c.getContext("2d")!;
    g.drawImage(img, 0, 0, c.width, c.height);
    const k = c.width / CARD_UNITS.w;
    // A picture inside an SVG isn't always painted when the SVG is copied
    // onto a canvas, so the photo is drawn here, from this site, on top.
    const at = /data-photo="([\d.]+) ([\d.]+) ([\d.]+)"/.exec(svg);
    if (at) {
      const [cx, cy, r] = at.slice(1).map(Number);
      const photo = await fetch("/portal/certificates/card?side=photo", { credentials: "same-origin" })
        .then((r) => (r.ok ? r.blob() : null))
        .then((b) => (b ? createImageBitmap(b) : null))
        .catch(() => null);
      if (photo) {
        const s = Math.min(photo.width, photo.height);
        g.save();
        g.beginPath();
        g.arc(cx * k, cy * k, r * k, 0, Math.PI * 2);
        g.clip();
        g.drawImage(photo, (photo.width - s) / 2, (photo.height - s) / 2, s, s, (cx - r) * k, (cy - r) * k, 2 * r * k, 2 * r * k);
        g.restore();
        photo.close();
      }
    }
    const seal = /data-seal="([\d.]+) ([\d.]+) ([\d.]+)"/.exec(svg);
    return { canvas: c, seal: seal ? seal.slice(1).map(Number) : null };
  } finally {
    URL.revokeObjectURL(url);
  }
}

