import "server-only";
import { certificateAssets, FACES, type Assets, type Face } from "./assets";
import { certificateWording, recognitionOf, signatoriesFor, type CertEdition, type CertificateData, type Run } from "./kinds";
import { circlePath, fmt as f, guillocheFrame, rosette, roundedRect, scallop } from "./geometry";

/**
 * Draws a certificate as one SVG, A4 landscape, in millimetres. Every line
 * of text is measured and placed here, so the screen, the 3D view and the
 * PDF are the same certificate to the millimetre.
 *
 *   layer "colour"  the certificate as printed
 *   layer "foil"    white where it's gold foil, black elsewhere: the 3D
 *                   view uses it to make the gold shine and stand up
 *   layer "back"    the reverse of the paper, seen when it's turned over in 3D
 *   fonts "embed"   carries its own fonts, for drawing in the browser
 *   fonts "outline" every letter drawn as a shape, so it needs no fonts at
 *                   all: what the browser paints is complete the moment the
 *                   image is decoded (the website and 3D view use this)
 *   fonts "none"    for the PDF, which embeds the same fonts itself
 *   watermark       a line repeated across the whole sheet, for the copy
 *                   shown on the public check page
 */
export interface RenderOpts {
  layer?: "colour" | "foil" | "back";
  fonts?: "embed" | "outline" | "none";
  watermark?: string;
}

export const PAGE = { w: 297, h: 210 } as const;

const C = {
  navy: "#1a3154",
  ink: "#0f1b2e",
  band: "#14284a",
  gold: "#b08a3a",
  goldLight: "#e2c47e",
  goldDark: "#7a5c14",
  slate: "#555f6e",
  body: "#3c4655",
  mist: "#c9d8ec",
  sig: "#14233f",
};

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** The width of some text in millimetres, with kerning, plus letter spacing between characters. */
function measure(a: Assets, face: Face, size: number, text: string, spacing = 0) {
  const font = a.fonts[face];
  const run = font.layout(text);
  return (run.advanceWidth / font.unitsPerEm) * size + spacing * Math.max(0, [...text].length - 1);
}

/** Where the baseline sits in a line box, like CSS centring the glyphs in the line height. */
function baseline(a: Assets, face: Face, size: number, top: number, lineHeight = 1) {
  const font = a.fonts[face];
  const asc = (font.ascent / font.unitsPerEm) * size;
  const desc = (-font.descent / font.unitsPerEm) * size;
  return top + (size * lineHeight - (asc + desc)) / 2 + asc;
}

type TextOpts = { size: number; fill: string; spacing?: number; anchor?: "start" | "middle"; opacity?: number };

/**
 * While drawing with fonts "outline": each glyph used, defined once and then
 * placed with <use>. Null when drawing real text. Drawing is synchronous, so
 * one module-level table is safe.
 */
let glyphs: Map<string, string> | null = null;
const FACE_IDS = Object.keys(FACES) as Face[];
/** Font units to millimetres, precise enough for 0.001 mm at any size. */
const k6 = (n: number) => Number(n.toPrecision(6)).toString();

/** The id of a glyph's shape, or null for one with nothing to draw (a space). */
function glyphId(face: Face, g: { id: number; path: { toSVG(): string } }): string | null {
  const id = `g${FACE_IDS.indexOf(face)}-${g.id}`;
  let d = glyphs!.get(id);
  if (d === undefined) {
    d = g.path.toSVG();
    glyphs!.set(id, d);
  }
  return d ? id : null;
}

/** The glyphs of a line of text as shapes, set exactly as measure() measures them. */
function outlined(a: Assets, face: Face, x: number, y: number, s: string, o: TextOpts) {
  const font = a.fonts[face];
  const run = font.layout(s);
  const k = o.size / font.unitsPerEm;
  const sp = (o.spacing ?? 0) / k;
  let pen = 0;
  const uses: string[] = [];
  run.glyphs.forEach((g, i) => {
    const p = run.positions[i];
    const id = glyphId(face, g);
    if (id) uses.push(`<use href="#${id}" x="${Math.round(pen + p.xOffset)}"${p.yOffset ? ` y="${Math.round(p.yOffset)}"` : ""}/>`);
    pen += p.xAdvance + sp;
  });
  return `<g transform="translate(${f(x)} ${f(y)}) scale(${k6(k)} ${k6(-k)})" fill="${o.fill}"${o.opacity != null ? ` fill-opacity="${o.opacity}"` : ""}>${uses.join("")}</g>`;
}

/**
 * Text along a path, as a browser lays out textPath: each glyph's middle on
 * the path, turned to follow it. `at(d)` gives the point and direction
 * (radians) a distance d along the path.
 */
function alongPath(a: Assets, face: Face, size: number, spacing: number, s: string, at: (d: number) => { x: number; y: number; t: number }, fill: string, opacity?: number) {
  if (!glyphs) throw new Error("alongPath is for outlined drawing");
  const font = a.fonts[face];
  const run = font.layout(s);
  const k = size / font.unitsPerEm;
  let dist = 0;
  const uses: string[] = [];
  run.glyphs.forEach((g, i) => {
    const adv = run.positions[i].xAdvance;
    const id = glyphId(face, g);
    if (id) {
      const m = at(dist + (adv * k) / 2);
      uses.push(`<use href="#${id}" transform="translate(${f(m.x)} ${f(m.y)}) rotate(${((m.t * 180) / Math.PI).toFixed(2)}) scale(${k6(k)} ${k6(-k)}) translate(${Math.round(-adv / 2)} 0)"/>`);
    }
    dist += adv * k + spacing;
  });
  return `<g fill="${fill}"${opacity != null ? ` fill-opacity="${opacity}"` : ""}>${uses.join("")}</g>`;
}

/** The glyph shapes used so far, as <defs>. */
const glyphDefs = () => (glyphs && glyphs.size ? `<defs>${[...glyphs].filter(([, d]) => d).map(([id, d]) => `<path id="${id}" d="${d}"/>`).join("")}</defs>` : "");

/** Runs a drawing with every letter as a shape, or as real text. */
function drawing(opts: RenderOpts, draw: () => string): string {
  if (opts.fonts !== "outline") return draw();
  glyphs = new Map();
  try {
    return draw();
  } finally {
    glyphs = null;
  }
}

function text(a: Assets, face: Face, x: number, y: number, s: string, o: TextOpts) {
  const sp = o.spacing ?? 0;
  // Centre by measuring, rather than text-anchor, so letter spacing and
  // every renderer agree on where the text starts.
  const x0 = o.anchor === "middle" ? x - measure(a, face, o.size, s, sp) / 2 : x;
  if (glyphs) return outlined(a, face, x0, y, s, o);
  return `<text x="${f(x0)}" y="${f(y)}" font-family="${face}" font-size="${f(o.size)}"${sp ? ` letter-spacing="${f(sp)}"` : ""} fill="${o.fill}"${o.opacity != null ? ` fill-opacity="${o.opacity}"` : ""}>${esc(s)}</text>`;
}

const FACE_FOR: Record<NonNullable<Run["style"]> | "normal", Face> = { normal: "Inter", bold: "Inter SemiBold", italic: "Inter Italic" };

type Word = { text: string; face: Face; w: number; joined?: boolean };

/** Splits runs into words, keeping each word's face. A word that follows a run without a space (", " after bold text) is joined to the one before. */
function words(a: Assets, runs: Run[], size: number, faces: Record<string, Face> = FACE_FOR): Word[] {
  const out: Word[] = [];
  let glue = false;
  for (const r of runs) {
    const face = faces[r.style ?? "normal"];
    r.text.split(/( +)/).forEach((p, i) => {
      if (!p || /^ +$/.test(p)) return;
      out.push({ text: p, face, w: measure(a, face, size, p), joined: i === 0 && glue && out.length > 0 });
    });
    glue = !/ $/.test(r.text);
  }
  return out;
}

type Line = { items: Word[]; w: number };

function wrap(a: Assets, ws: Word[], size: number, max: number): Line[] {
  const space = (face: Face) => measure(a, face, size, " ");
  const lines: Line[] = [];
  let cur: Line = { items: [], w: 0 };
  // Joined words (a comma after bold text) move together with the word before.
  const groups: Word[][] = [];
  for (const w of ws) {
    if (w.joined && groups.length) groups[groups.length - 1].push(w);
    else groups.push([w]);
  }
  for (const g of groups) {
    const gw = g.reduce((s, w) => s + w.w, 0);
    const add = cur.items.length ? space(g[0].face) + gw : gw;
    if (cur.items.length && cur.w + add > max) {
      lines.push(cur);
      cur = { items: [], w: 0 };
    }
    cur.w += cur.items.length ? space(g[0].face) + gw : gw;
    cur.items.push(...g);
  }
  if (cur.items.length) lines.push(cur);
  return lines;
}

/** Wraps to the fewest lines, then evens them out so no line is left short. */
function balanced(a: Assets, ws: Word[], size: number, max: number): Line[] {
  const first = wrap(a, ws, size, max);
  if (first.length < 2) return first;
  let lo = max * 0.4;
  let hi = max;
  let best = first;
  for (let i = 0; i < 18; i++) {
    const mid = (lo + hi) / 2;
    const t = wrap(a, ws, size, mid);
    if (t.length === first.length) {
      best = t;
      hi = mid;
    } else lo = mid;
  }
  return best;
}

/** Draws wrapped lines centred on cx, one text element per run of the same face. */
function drawLines(a: Assets, lines: Line[], cx: number, top: number, size: number, lh: number, fill: (face: Face) => string) {
  const out: string[] = [];
  lines.forEach((line, i) => {
    const y = baseline(a, line.items[0].face, size, top + i * size * lh, lh);
    let x = cx - line.w / 2;
    let seg: { face: Face; text: string; x: number } | null = null;
    const flush = () => {
      if (seg) out.push(text(a, seg.face, seg.x, y, seg.text, { size, fill: fill(seg.face) }));
      seg = null;
    };
    line.items.forEach((w, j) => {
      const gap = j === 0 || w.joined ? "" : " ";
      if (seg && seg.face === w.face) {
        seg.text += gap + w.text;
      } else {
        const gx = gap ? x + measure(a, w.face, size, " ") : x;
        flush();
        seg = { face: w.face, text: w.text, x: gx };
      }
      x += (gap ? measure(a, w.face, size, " ") : 0) + w.w;
    });
    flush();
  });
  return out.join("");
}

/** The gold seal, scaled about its centre. */
function seal(cx: number, cy: number, scale: number, label: string, foil: boolean) {
  const R = 19;
  const ring = `IL26 · INSPIRE LINCOLN · NATIONAL MEDICAL RESEARCH CONFERENCE · ${label} · `;
  const id = foil ? "f" : "c";
  const fill = (c: string) => (foil ? "#fff" : c);
  const fine = (c: string, op: number) => (foil ? `stroke="#bbb" stroke-opacity="${op}"` : `stroke="${c}" stroke-opacity="${op}"`);
  return `<g transform="translate(${f(cx)} ${f(cy)}) scale(${scale}) translate(${f(-cx)} ${f(-cy)})">
  ${
    foil
      ? ""
      : `<defs>
    <radialGradient id="foil-${id}" cx="38%" cy="32%" r="80%"><stop offset="0" stop-color="#f6e7b8"/><stop offset=".35" stop-color="${C.goldLight}"/><stop offset=".7" stop-color="${C.gold}"/><stop offset="1" stop-color="${C.goldDark}"/></radialGradient>
    <linearGradient id="sheen-${id}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".55"/><stop offset=".45" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".12"/></linearGradient>
  </defs>`
  }
  <path d="${scallop(cx, cy, R, 48, 1.1)}" fill="${foil ? "#fff" : `url(#foil-${id})`}" stroke="${fill(C.goldDark)}" stroke-width=".15"/>
  <g fill="none" stroke-width=".07" ${fine("#fff8e0", 0.8)}>${rosette({ cx, cy, R: 15.9, amp: 0.9, petals: 24, lines: 10 }).map((d) => `<path d="${d}"/>`).join("")}</g>
  <circle cx="${f(cx)}" cy="${f(cy)}" r="16.9" fill="none" stroke="${foil ? "#999" : C.goldDark}" stroke-width=".18"/>
  <circle cx="${f(cx)}" cy="${f(cy)}" r="11.6" fill="${foil ? "#fff" : `url(#foil-${id})`}" stroke="${foil ? "#999" : C.goldDark}" stroke-width=".18"/>
  <g fill="none" stroke-width=".06" ${fine("#fff6d8", 0.85)}>${rosette({ cx, cy, R: 8.6, amp: 2.4, petals: 12, lines: 14, inner: 0.4 }).map((d) => `<path d="${d}"/>`).join("")}</g>
  <circle cx="${f(cx)}" cy="${f(cy)}" r="5.9" fill="${fill(C.gold)}" stroke="${foil ? "#999" : C.goldDark}" stroke-width=".12"/>
  <path id="seal-ring-${id}" d="${circlePath(cx, cy, 14.2)}" fill="none"/>
  %%RING%%
  %%YEAR%%
  ${foil ? "" : `<path d="${scallop(cx, cy, R, 48, 1.1)}" fill="url(#sheen-${id})"/>`}
</g>`
    .replace("%%RING%%", `%%RING:${id}:${cx}:${cy}:${ring}%%`)
    .replace("%%YEAR%%", `%%YEAR:${cx}:${cy}%%`);
}

let fontCss: string | null = null;

/**
 * The certificate's fonts as CSS, each face as its own family. The browser
 * fetches this once (it never changes) and puts it into each certificate it
 * draws, which keeps every certificate download small.
 */
export function certificateFontCss() {
  if (fontCss) return fontCss;
  const a = certificateAssets();
  fontCss = (Object.keys(FACES) as Face[]).map((face) => `@font-face{font-family:"${face}";src:url(data:font/ttf;base64,${a.fontFiles[face].toString("base64")}) format("truetype")}`).join("");
  return fontCss;
}

/** Draws the certificate. */
export function renderCertificateSvg(cert: Pick<CertificateData, "parts" | "positions" | "name" | "serial">, ed: CertEdition, opts: RenderOpts = {}): string {
  return drawing(opts, () => (opts.layer === "back" ? renderBack(cert, ed, opts) : renderFront(cert, ed, opts)));
}

function renderFront(cert: Pick<CertificateData, "parts" | "positions" | "name" | "serial">, ed: CertEdition, opts: RenderOpts): string {
  const a = certificateAssets();
  const foil = opts.layer === "foil";
  const W = PAGE.w;
  const H = PAGE.h;
  const cx = W / 2;
  const wd = certificateWording(cert, ed);
  // In the foil layer, everything that isn't gold is black.
  const ink = (c: string) => (foil ? "#000" : c);
  const gold = (c: string) => (foil ? "#fff" : c);

  const B = 4.5; // the navy band round the page
  const P = { x: 10.5, y: 29, w: W - 21, h: 155, r: 6 }; // the white card
  const parts: string[] = [];

  // ---- Paper ----------------------------------------------------------------
  parts.push(`<rect width="${W}" height="${H}" fill="${foil ? "#000" : "#dae7f8"}"/>`);
  if (!foil) parts.push(`<image href="${a.silk.href}" x="0" y="0" width="${W}" height="${H}" preserveAspectRatio="xMidYMid slice"/>`);

  // ---- The navy band with its guilloche, edged in gold ------------------------
  parts.push(`<path fill-rule="evenodd" fill="${ink(C.band)}" d="M0 0H${W}V${H}H0Z ${roundedRect(B, B, W - 2 * B, H - 2 * B, 2)}"/>`);
  if (!foil) {
    parts.push(`<clipPath id="edge"><path fill-rule="evenodd" d="M0 0H${W}V${H}H0Z M${B} ${B}H${W - B}V${H - B}H${B}Z"/></clipPath>`);
    parts.push(
      `<g clip-path="url(#edge)" fill="none" stroke="${C.mist}" stroke-width=".07">${guillocheFrame({ x: 2.25, y: 2.25, w: W - 4.5, h: H - 4.5, r: 1.5, amp: 1.5, lines: 7, waves: 200 })
        .map((d) => `<path d="${d}"/>`)
        .join("")}</g>`,
    );
  }
  parts.push(`<path d="${roundedRect(B, B, W - 2 * B, H - 2 * B, 2)}" fill="none" stroke="${gold(C.gold)}" stroke-width=".45"/>`);

  // A faint rosette on the blue behind the partner logos.
  if (!foil) {
    parts.push(
      `<clipPath id="outside"><path fill-rule="evenodd" d="M0 0H${W}V${H}H0Z ${roundedRect(P.x, P.y, P.w, P.h, P.r)}"/></clipPath>` +
        `<g clip-path="url(#outside)" fill="none" stroke="#fff" stroke-width=".12" stroke-opacity=".35">${rosette({ cx, cy: 195, R: 120, amp: 10, petals: 40, lines: 22, steps: 1440 })
          .map((d) => `<path d="${d}"/>`)
          .join("")}</g>`,
    );
  }

  // ---- Header: conference logo and the University of Lincoln --------------------
  if (!foil) {
    const lh = 14;
    const s = lh / a.logo.vb[3];
    const lx = P.x + 1;
    const ly = 9.75;
    parts.push(`<g transform="translate(${f(lx - a.logo.vb[0] * s)} ${f(ly - a.logo.vb[1] * s)}) scale(${f(s)})">${a.logo.body}</g>`);
    const uh = 11.5;
    const uw = (uh * a.lincoln.w) / a.lincoln.h;
    parts.push(`<image href="${a.lincoln.href}" x="${f(W - P.x - 1 - uw)}" y="11" width="${f(uw)}" height="${uh}" preserveAspectRatio="none"/>`);
  }

  // ---- The card -----------------------------------------------------------
  parts.push(`<path d="${roundedRect(P.x, P.y, P.w, P.h, P.r)}" fill="${ink("#fff")}"/>`);
  if (!foil) {
    parts.push(`<clipPath id="card"><path d="${roundedRect(P.x, P.y, P.w, P.h, P.r)}"/></clipPath>`);
    parts.push(
      `<defs><pattern id="fine" width="2.4" height="2.4" patternUnits="userSpaceOnUse" patternTransform="rotate(32)"><path d="M0 1.2 Q .6 .55 1.2 1.2 T 2.4 1.2" fill="none" stroke="${C.navy}" stroke-width=".05" stroke-opacity=".09"/></pattern></defs>`,
    );
    parts.push(`<g clip-path="url(#card)"><rect x="${P.x}" y="${P.y}" width="${P.w}" height="${P.h}" fill="url(#fine)"/>`);
    parts.push(`<g fill="none" stroke="${C.navy}" stroke-width=".09" stroke-opacity=".06">${rosette({ cx, cy: 100, R: 46, amp: 8, petals: 18, lines: 36, inner: 1.4 }).map((d) => `<path d="${d}"/>`).join("")}</g>`);
    parts.push(`<g fill="none" stroke="#3a5f94" stroke-width=".08" stroke-opacity=".08">${rosette({ cx, cy: 100, R: 26, amp: 5, petals: 12, lines: 24, inner: 0.9 }).map((d) => `<path d="${d}"/>`).join("")}</g></g>`);
  }
  // The gold ribbon inside the card's edge.
  parts.push(
    `<g fill="none" stroke="${gold(C.gold)}" stroke-width="${foil ? ".12" : ".07"}">${guillocheFrame({ x: P.x + 1.6, y: P.y + 1.6, w: P.w - 3.2, h: P.h - 3.2, r: P.r - 1.4, amp: 0.85, lines: 5, waves: 260, mod: 0.2 })
      .map((d) => `<path d="${d}"/>`)
      .join("")}</g>`,
  );
  parts.push(`<path d="${roundedRect(P.x, P.y, P.w, P.h, P.r)}" fill="none" stroke="${ink(C.navy)}" stroke-width=".7"/>`);
  parts.push(`<path d="${roundedRect(P.x + 0.9, P.y + 0.9, P.w - 1.8, P.h - 1.8, P.r - 0.8)}" fill="none" stroke="${gold(C.gold)}" stroke-width=".4"/>`);
  parts.push(`<path d="${roundedRect(P.x + 3.3, P.y + 3.3, P.w - 6.6, P.h - 6.6, P.r - 3)}" fill="none" stroke="${gold(C.gold)}" stroke-width=".15"/>`);

  // Microtext round the inside of the card, carrying the certificate number.
  if (!foil) {
    const mi = 4.6;
    const r = P.r - mi > 0.5 ? P.r - mi : 1.4;
    const micro = `M${f(P.x + mi + r)},${f(P.y + mi)}H${f(P.x + P.w - mi - r)}A${r} ${r} 0 0 1 ${f(P.x + P.w - mi)},${f(P.y + mi + r)}V${f(P.y + P.h - mi - r)}A${r} ${r} 0 0 1 ${f(P.x + P.w - mi - r)},${f(P.y + P.h - mi)}H${f(P.x + mi + r)}A${r} ${r} 0 0 1 ${f(P.x + mi)},${f(P.y + P.h - mi - r)}V${f(P.y + mi + r)}A${r} ${r} 0 0 1 ${f(P.x + mi + r)},${f(P.y + mi)}Z`;
    const line = `INSPIRE NATIONAL MEDICAL RESEARCH CONFERENCE ${ed.year} · LINCOLN MEDICAL SCHOOL · UNIVERSITY OF LINCOLN · ${cert.serial ?? "SPECIMEN"} · `;
    const per = 2 * (P.w - 2 * mi) + 2 * (P.h - 2 * mi);
    const once = measure(a, "Inter Medium", 0.78, line, 0.12) + 0.12;
    const micro_text = line.repeat(Math.max(1, Math.floor(per / once)));
    if (glyphs) {
      // The same rounded rectangle, walked clockwise from the top-left.
      const x0 = P.x + mi;
      const y0 = P.y + mi;
      const x1 = P.x + P.w - mi;
      const y1 = P.y + P.h - mi;
      const sx = x1 - x0 - 2 * r;
      const sy = y1 - y0 - 2 * r;
      const q = (Math.PI / 2) * r;
      type Seg = { len: number; at: (u: number) => { x: number; y: number; t: number } };
      const corner = (ccx: number, ccy: number, from: number): Seg => ({
        len: q,
        at: (u) => {
          const th = from + u / r;
          return { x: ccx + r * Math.cos(th), y: ccy + r * Math.sin(th), t: th + Math.PI / 2 };
        },
      });
      const segs: Seg[] = [
        { len: sx, at: (u) => ({ x: x0 + r + u, y: y0, t: 0 }) },
        corner(x1 - r, y0 + r, -Math.PI / 2),
        { len: sy, at: (u) => ({ x: x1, y: y0 + r + u, t: Math.PI / 2 }) },
        corner(x1 - r, y1 - r, 0),
        { len: sx, at: (u) => ({ x: x1 - r - u, y: y1, t: Math.PI }) },
        corner(x0 + r, y1 - r, Math.PI / 2),
        { len: sy, at: (u) => ({ x: x0, y: y1 - r - u, t: -Math.PI / 2 }) },
        corner(x0 + r, y0 + r, Math.PI),
      ];
      const total = segs.reduce((t, g) => t + g.len, 0);
      // Like textPath, letters that would run past the end aren't drawn.
      const fit = (str: string) => {
        let out = str;
        while (out && measure(a, "Inter Medium", 0.78, out, 0.12) > total) out = out.slice(0, -1);
        return out;
      };
      parts.push(
        alongPath(a, "Inter Medium", 0.78, 0.12, fit(micro_text), (d) => {
          for (const g of segs) {
            if (d <= g.len) return g.at(d);
            d -= g.len;
          }
          return segs[segs.length - 1].at(segs[segs.length - 1].len);
        }, C.navy, 0.75),
      );
    } else {
      parts.push(`<path id="micro" d="${micro}" fill="none"/>`);
      parts.push(`<text font-family="Inter Medium" font-size=".78" letter-spacing=".12" fill="${C.navy}" fill-opacity=".75"><textPath href="#micro">${esc(micro_text)}</textPath></text>`);
    }
  }

  // ---- The words --------------------------------------------------------------
  const top = P.y; // card-relative positions below are added to this
  let y = top + 11;

  // Kicker: small gold capitals.
  {
    const t = wd.kicker.toUpperCase();
    // Several roles make a long line: shrink it to fit the card.
    let s = 2.9;
    while (s > 2 && measure(a, "Inter SemiBold", s, t, 0.62 * s) > 200) s -= 0.05;
    const sp = 0.62 * s;
    parts.push(text(a, "Inter SemiBold", cx + sp / 2, baseline(a, "Inter SemiBold", s, y), t, { size: s, fill: gold(C.goldDark), spacing: sp, anchor: "middle" }));
    y += s;
  }

  // Title: "Certificate of Attendance", with "of" in italics.
  {
    const s = 15.5;
    y += 3.6;
    const pieces: [Face, string][] = [
      ["Fraunces", "Certificate "],
      ["Fraunces Italic", "of"],
      ["Fraunces", ` ${wd.of}`],
    ];
    const total = pieces.reduce((t, [face, str]) => t + measure(a, face, s, str), 0);
    let x = cx - total / 2;
    const by = baseline(a, "Fraunces", s, y);
    for (const [face, str] of pieces) {
      const lead = str.startsWith(" ") ? measure(a, face, s, " ") : 0;
      parts.push(text(a, face, x + lead, by, str.trim(), { size: s, fill: ink(C.navy) }));
      x += measure(a, face, s, str);
    }
    y += s;
  }

  // Ornament: gold rules with diamonds.
  {
    y += 4.6;
    const w = 84;
    const x = cx - w / 2;
    parts.push(
      `<g transform="translate(${f(x)} ${f(y)})"><path d="M0 1.5H35M49 1.5H84" stroke="${gold(C.gold)}" stroke-width=".3"/><path d="M42 0L43.5 1.5L42 3L40.5 1.5Z" fill="${gold(C.gold)}"/><path d="M38 .6L38.9 1.5L38 2.4L37.1 1.5ZM46 .6L46.9 1.5L46 2.4L45.1 1.5Z" fill="${ink(C.navy)}"/></g>`,
    );
    y += 3;
  }

  // "This is to certify that"
  {
    const s = 3.5;
    y += 4.6;
    const sp = 0.16 * s;
    parts.push(text(a, "Inter", cx + sp / 2, baseline(a, "Inter", s, y), "THIS IS TO CERTIFY THAT", { size: s, fill: ink(C.slate), spacing: sp, anchor: "middle" }));
    y += s;
  }

  // The name, made smaller if it's very long.
  {
    let s = 12.5;
    const max = 230;
    const name = cert.name.trim();
    const w = measure(a, "Fraunces SemiBold Italic", s, name);
    if (w > max) s = Math.max(7, (s * max) / w);
    y += 4.2;
    parts.push(text(a, "Fraunces SemiBold Italic", cx, baseline(a, "Fraunces SemiBold Italic", s, y, 1.08) + (12.5 - s) * 0.54, name, { size: s, fill: ink(C.ink), anchor: "middle" }));
    y += 12.5 * 1.08;
  }

  // The gold rule under the name, fading at both ends.
  {
    y += 2.2;
    if (foil) parts.push(`<rect x="${cx - 75}" y="${f(y)}" width="150" height=".25" fill="#fff"/>`);
    else
      parts.push(
        `<defs><linearGradient id="rule"><stop offset="0" stop-color="${C.gold}" stop-opacity="0"/><stop offset=".18" stop-color="${C.gold}"/><stop offset=".82" stop-color="${C.gold}"/><stop offset="1" stop-color="${C.gold}" stop-opacity="0"/></linearGradient></defs><rect x="${cx - 75}" y="${f(y)}" width="150" height=".25" fill="url(#rule)"/>`,
      );
    y += 0.25;
  }

  // The body and, for talks and posters, the title. Shrinks a little if a
  // long title would run into the signatures.
  {
    const limit = top + 101;
    let scale = 1;
    let out = "";
    for (let tries = 0; tries < 8; tries++) {
      const s = 3.95 * scale;
      const lh = 1.62;
      let yy = y + 5;
      const lines = balanced(a, words(a, wd.body, s), s, 212);
      const body = drawLines(a, lines, cx, yy, s, lh, (face) => ink(face === "Inter SemiBold" ? C.ink : C.body));
      yy += lines.length * s * lh;
      let title = "";
      if (wd.title) {
        const ts = 4.9 * scale;
        const tlh = 1.32;
        yy += 1.2;
        const tl = balanced(a, words(a, [{ text: `“${wd.title}”` }], ts, { normal: "Fraunces Italic", bold: "Fraunces Italic", italic: "Fraunces Italic" }), ts, 226);
        title = drawLines(a, tl, cx, yy, ts, tlh, () => ink(C.navy));
        yy += tl.length * ts * tlh;
      }
      out = body + title;
      if (yy <= limit) break;
      scale *= 0.95;
    }
    parts.push(out);
  }

  // ---- Seal and signatures ----------------------------------------------------------
  parts.push(seal(P.x + 29, P.y + 121, 0.84, wd.sealLabel, foil));

  const lineY = P.y + 121.6;
  const cols = [62.5 + 26, cx, 208.5];
  const sigs: { key: keyof Assets["signatures"]; h: number; drop: number; who: string; role: string[] }[] = [
    { key: "danny", h: 12, drop: 0, who: "Prof Danny McLaughlin", role: ["DEPUTY HEAD OF LINCOLN MEDICAL SCHOOL"] },
    { key: "nadhisha", h: 12.5, drop: 0, who: "Nadhisha Kesavan", role: ["CONFERENCE CHAIR"] },
    { key: "nevin", h: 17, drop: 0.6, who: "Nevin Essel Boakye", role: ["CONFERENCE VICE CHAIR"] },
  ];
  // Nobody signs their own certificate: the other two do, spread across the row.
  const others = signatoriesFor(cert.name);
  const signing = sigs.filter((sg) => (others as readonly string[]).includes(sg.who));
  const at = signing.length === 2 ? [cx - 33, cx + 33] : cols;
  signing.forEach((sg, i) => {
    const x = at[i];
    const sig = a.signatures[sg.key];
    let h = sg.h;
    let w = (h * sig.w) / sig.h;
    if (w > 48) {
      w = 48;
      h = (w * sig.h) / sig.w;
    }
    const s = h / sig.h;
    const bottom = lineY + 1.6 + sg.drop;
    parts.push(`<line x1="${f(x - 26)}" y1="${f(lineY + 0.1)}" x2="${f(x + 26)}" y2="${f(lineY + 0.1)}" stroke="${ink(C.navy)}" stroke-opacity=".55" stroke-width=".2"/>`);
    if (!foil) parts.push(`<path transform="translate(${f(x - w / 2)} ${f(bottom - h)}) scale(${f(s)})" fill="${C.sig}" fill-rule="evenodd" d="${sig.d}"/>`);
    const nt = lineY + 0.2 + 2.8;
    parts.push(text(a, "Inter SemiBold", x, baseline(a, "Inter SemiBold", 3.3, nt, 1.2), sg.who, { size: 3.3, fill: ink(C.navy), anchor: "middle" }));
    // Titles in small capitals, a line each, all the same size.
    const rs = 2.25;
    sg.role.forEach((line, j) => {
      // A long line tightens its letter-spacing a little to stay within its column.
      const sp = measure(a, "Inter Medium", rs, line, 0.14 * rs) > 58 ? 0.06 * rs : 0.14 * rs;
      parts.push(text(a, "Inter Medium", x + sp / 2, baseline(a, "Inter Medium", 2.25, nt + 3.3 * 1.2 + 1.2 + j * 2.9, 1.3), line, { size: rs, fill: ink(C.slate), spacing: sp, anchor: "middle" }));
    });
  });

  // A special recognition is given by the committee as a whole.
  if (signing.length === 2 && recognitionOf(cert.parts).text) {
    const s = 2.1;
    const sp = 0.2 * s;
    parts.push(text(a, "Inter SemiBold", cx + sp / 2, baseline(a, "Inter SemiBold", s, lineY + 14.2), "ON BEHALF OF THE INSPIRE COMMITTEE", { size: s, fill: gold(C.goldDark), spacing: sp, anchor: "middle" }));
  }

  // ---- Certificate number --------------------------------------------------------
  {
    const s = 2.2;
    const label = "CERTIFICATE NO.";
    const num = cert.serial ?? "SPECIMEN";
    const sp1 = 0.16 * s;
    const sp2 = 0.1 * s;
    const lw = measure(a, "Inter Medium", s, label, sp1);
    const nw = measure(a, "Inter SemiBold", s, num, sp2);
    const total = lw + 1.6 + nw;
    const by = baseline(a, "Inter Medium", s, P.y + 142);
    let x = cx - total / 2;
    parts.push(text(a, "Inter Medium", x, by, label, { size: s, fill: ink(C.slate), spacing: sp1 }));
    x += lw + 1.6;
    parts.push(text(a, "Inter SemiBold", x, by, num, { size: s, fill: ink(C.navy), spacing: sp2 }));
  }

  // ---- Partners ---------------------------------------------------------------------
  if (!foil) {
    const s = 2;
    const sp = 0.22 * s;
    parts.push(text(a, "Inter SemiBold", cx + sp / 2, baseline(a, "Inter SemiBold", s, 187.8), "IN COLLABORATION WITH", { size: s, fill: C.goldDark, spacing: sp, anchor: "middle" }));
    const logos = [
      { img: a.partners.nottingham, h: 9.4 },
      { img: a.partners.leicester, h: 9.0 },
      { img: a.partners.uea, h: 6.6 },
    ].map((l) => ({ ...l, w: (l.h * l.img.w) / l.img.h }));
    const gap = 9;
    const total = logos.reduce((t, l) => t + l.w, 0) + gap * (logos.length - 1);
    const mid = 187.8 + s + 2.4 + 9.4 / 2;
    let x = cx - total / 2;
    for (const l of logos) {
      parts.push(`<image href="${l.img.href}" x="${f(x)}" y="${f(mid - l.h / 2)}" width="${f(l.w)}" height="${f(l.h)}" preserveAspectRatio="none"/>`);
      x += l.w + gap;
    }
  }

  // ---- Seal text, last, so it can use the measured fonts ------------------------------
  // A copy for checking, not for printing: a line repeated diagonally
  // across everything, signatures included.
  if (opts.watermark && !foil) {
    const line = ` ${opts.watermark} ·`.repeat(8);
    // One row, drawn once and repeated.
    const rows: string[] = [`<defs><g id="wm-row">${text(a, "Inter SemiBold", 0, 0, line, { size: 5.2, fill: C.navy, spacing: 1.1 })}</g></defs>`];
    for (let y = -150; y <= H + 150; y += 21) {
      const shift = ((y / 21) % 2) * 40;
      rows.push(`<use href="#wm-row" x="${f(-160 - shift)}" y="${f(y)}"/>`);
    }
    parts.push(`<g transform="rotate(-24 ${cx} ${H / 2})" fill-opacity=".1" style="pointer-events:none">${rows.join("")}</g>`);
  }

  let body = parts.join("\n");
  body = body.replace(/%%RING:(\w):([\d.-]+):([\d.-]+):([^%]+)%%/g, (_m, id: string, rx: string, ry: string, ring: string) => {
    if (foil) return "";
    const circ = 2 * Math.PI * 14.2;
    const n = [...ring].length;
    // A long label makes the type smaller rather than squeezing the letters together.
    const minGap = 0.14;
    let s = 2.05;
    const natural2 = measure(a, "Inter Bold", s, ring);
    if (natural2 + n * minGap > circ) s = (s * (circ - n * minGap)) / natural2;
    const natural = measure(a, "Inter Bold", s, ring);
    const sp = (circ - natural) / n;
    if (glyphs) {
      // circlePath starts at the left and runs clockwise over the top.
      const ox = Number(rx);
      const oy = Number(ry);
      const r = 14.2;
      return alongPath(a, "Inter Bold", s, sp, ring, (d) => {
        const th = d / r;
        return { x: ox - r * Math.cos(th), y: oy - r * Math.sin(th), t: Math.atan2(-Math.cos(th), Math.sin(th)) };
      }, C.goldDark);
    }
    return `<text font-family="Inter Bold" font-size="${f(s)}" letter-spacing="${f(sp)}" fill="${C.goldDark}"><textPath href="#seal-ring-${id}">${esc(ring)}</textPath></text>`;
  });
  body = body.replace(/%%YEAR:([\d.]+):([\d.]+)%%/g, (_m, sx: string, sy: string) => {
    const x = Number(sx);
    const yy = Number(sy);
    return text(a, "Fraunces Bold", x, yy + 1.6, String(ed.year), { size: 4.4, fill: foil ? "#ddd" : "#fffaf0", anchor: "middle" });
  });

  const style = opts.fonts === "embed" ? `<style>${certificateFontCss()}</style>` : "";

  return `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 ${W} ${H}" width="${W}mm" height="${H}mm">${style}${glyphDefs()}<title>${esc(`${wd.label}: ${cert.name}`)}</title>\n${body}\n</svg>`;
}

/** The reverse: plain paper with the band, the conference mark and how to check the certificate. */
function renderBack(cert: Pick<CertificateData, "parts" | "positions" | "name" | "serial">, ed: CertEdition, opts: RenderOpts): string {
  const a = certificateAssets();
  const W = PAGE.w;
  const H = PAGE.h;
  const cx = W / 2;
  const B = 4.5;
  const parts: string[] = [];
  parts.push(`<rect width="${W}" height="${H}" fill="#f7f8fb"/>`);
  parts.push(`<path fill-rule="evenodd" fill="${C.band}" d="M0 0H${W}V${H}H0Z ${roundedRect(B, B, W - 2 * B, H - 2 * B, 2)}"/>`);
  parts.push(
    `<clipPath id="edge"><path fill-rule="evenodd" d="M0 0H${W}V${H}H0Z M${B} ${B}H${W - B}V${H - B}H${B}Z"/></clipPath><g clip-path="url(#edge)" fill="none" stroke="${C.mist}" stroke-width=".07">${guillocheFrame({ x: 2.25, y: 2.25, w: W - 4.5, h: H - 4.5, r: 1.5, amp: 1.5, lines: 7, waves: 200 })
      .map((d) => `<path d="${d}"/>`)
      .join("")}</g>`,
  );
  parts.push(`<path d="${roundedRect(B, B, W - 2 * B, H - 2 * B, 2)}" fill="none" stroke="${C.gold}" stroke-width=".45"/>`);
  parts.push(`<g fill="none" stroke="${C.navy}" stroke-width=".09" stroke-opacity=".07">${rosette({ cx, cy: 92, R: 52, amp: 9, petals: 18, lines: 36, inner: 1.4 }).map((d) => `<path d="${d}"/>`).join("")}</g>`);
  const lh = 17;
  const s = lh / a.logo.vb[3];
  const lw = a.logo.vb[2] * s;
  parts.push(`<g transform="translate(${f(cx - lw / 2 - a.logo.vb[0] * s)} ${f(78 - a.logo.vb[1] * s)}) scale(${f(s)})">${a.logo.body}</g>`);
  const t = (face: Face, y: number, str: string, size: number, fill: string, sp = 0) => text(a, face, cx + sp / 2, y, str, { size, fill, spacing: sp, anchor: "middle" });
  parts.push(t("Inter Medium", 112, "CERTIFICATE NO.", 2.4, C.slate, 0.16 * 2.4));
  parts.push(t("Inter SemiBold", 118.5, cert.serial ?? "SPECIMEN", 4.2, C.navy, 0.1 * 4.2));
  parts.push(t("Inter", 128, "Check this certificate at inspirelincoln.uk/verify", 3, C.body));
  parts.push(t("Inter SemiBold", 186, "IN COLLABORATION WITH THE UNIVERSITIES OF NOTTINGHAM, LEICESTER AND EAST ANGLIA", 1.9, C.goldDark, 0.18 * 1.9));
  parts.push(t("Inter", 191.5, `${conferenceNameFor(ed)} · ${ed.venueName}, ${ed.venueInstitution}`, 2.1, C.slate));
  const style = opts.fonts === "embed" ? `<style>${certificateFontCss()}</style>` : "";
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}mm" height="${H}mm">${style}${glyphDefs()}\n${parts.join("\n")}\n</svg>`;
}

const conferenceNameFor = (ed: CertEdition) => `INSPIRE Lincoln ${ed.year} National Medical Research Conference`;

/**
 * The text tools, for other keepsakes drawn the same way (the Delegate Card):
 * measured with the certificate's own fonts and, inside drawing() with fonts
 * "outline", every letter a shape.
 */
export const svgText = { measure, baseline, text, alongPath, drawing, glyphDefs: () => glyphDefs(), esc };
