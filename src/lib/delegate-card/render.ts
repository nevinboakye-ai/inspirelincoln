import "server-only";
import QRCode from "qrcode";
import { certificateAssets, type Face } from "@/lib/certificates/assets";
import { svgText } from "@/lib/certificates/render";
import { guillocheFrame, rosette } from "@/lib/certificates/geometry";
import { isGoldCard, type LanyardTone } from "@/lib/lanyard-tone";
import { cardQrText, type DelegateCard } from "./server";

/**
 * The Delegate Card as one SVG, front or back, drawn to match the lanyard
 * on My Hub. Every letter is a shape and every picture is carried inside,
 * so the browser can turn it into a PNG or print it exactly as shown.
 *
 * Units are 1/25 of the on-screen card's rem: the card is 500 by 760,
 * the same 5 : 7.6 as the lanyard.
 */
export const CARD = { w: 500, h: 760 } as const;

/** Pictures the card carries, each as a data: link. */
export interface CardImages {
  markWhite: string;
  markNavy: string;
  photo: string | null;
  uniLogo: { href: string; w: number; h: number } | null;
}

const REM = 25;
const COL = {
  midnight: "#0c182c",
  navy: "#1a3154",
  ivory: "#fbfaf6",
  paper: "#f6f3ec",
  ink: "#0f1b2e",
  slate: "#3c4655",
  gold: "#d4af5a",
  gold300: "#e6c97f",
  gold600: "#a5802a",
  gold700: "#7a5c14",
  cyan: "#c9d8ec",
  violet: "#9fb4d4",
  success: "#0e6f4f",
  white: "#ffffff",
};

const fx = (n: number) => Number(n.toFixed(2)).toString();

type Opts = { size: number; fill: string; spacing?: number; anchor?: "start" | "middle"; opacity?: number };

function tools() {
  const a = certificateAssets();
  const w = (face: Face, size: number, s: string, spacing = 0) => svgText.measure(a, face, size, s, spacing);
  const t = (face: Face, x: number, top: number, s: string, o: Opts & { lineHeight?: number; end?: boolean }) => {
    const y = svgText.baseline(a, face, o.size, top, o.lineHeight ?? 1);
    const x0 = o.end ? x - w(face, o.size, s, o.spacing) : x;
    return svgText.text(a, face, x0, y, s, o);
  };
  /** Words into lines no wider than max; at most `limit` lines, the last cut short with an ellipsis. */
  const wrap = (face: Face, size: number, s: string, max: number, limit = 9, spacing = 0) => {
    const lines: string[] = [];
    let line = "";
    for (const word of s.split(/\s+/).filter(Boolean)) {
      const next = line ? `${line} ${word}` : word;
      if (!line || w(face, size, next, spacing) <= max) line = next;
      else {
        lines.push(line);
        line = word;
      }
    }
    if (line) lines.push(line);
    if (lines.length > limit) {
      const kept = lines.slice(0, limit);
      kept[limit - 1] = fit(face, size, `${kept[limit - 1]} ${lines.slice(limit).join(" ")}`, max, spacing);
      return kept;
    }
    return lines.map((l) => fit(face, size, l, max, spacing));
  };
  /** One line, cut short with an ellipsis if it's too wide. */
  const fit = (face: Face, size: number, s: string, max: number, spacing = 0) => {
    if (w(face, size, s, spacing) <= max) return s;
    let cut = s;
    while (cut.length > 1 && w(face, size, `${cut}…`, spacing) > max) cut = cut.slice(0, -1).trimEnd();
    return `${cut}…`;
  };
  return { w, t, wrap, fit };
}

const GOLD_GRADIENT = (id: string) =>
  `<linearGradient id="${id}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${COL.gold300}"/><stop offset="0.55" stop-color="${COL.gold}"/><stop offset="1" stop-color="#c9a24c"/></linearGradient>`;

/** The faint grid in the corner of the lanyard's header, fading out from the top right. */
function grid(x: number, y: number, w: number, h: number, colour: string, opacity: number, id: string) {
  return (
    `<defs><pattern id="${id}-p" width="28" height="28" patternUnits="userSpaceOnUse"><path d="M0 0.75H28M0.75 0V28" stroke="${colour}" stroke-opacity="0.35" stroke-width="1.5"/></pattern>` +
    `<radialGradient id="${id}-g" cx="0.8" cy="0" r="1" gradientTransform="translate(0.8 0) scale(1.2 0.9) translate(-0.8 0)"><stop offset="0.2" stop-color="#fff"/><stop offset="0.75" stop-color="#fff" stop-opacity="0"/></radialGradient>` +
    `<mask id="${id}-m" maskContentUnits="objectBoundingBox"><rect width="1" height="1" fill="url(#${id}-g)"/></mask></defs>` +
    `<rect x="${fx(x)}" y="${fx(y)}" width="${fx(w)}" height="${fx(h)}" fill="url(#${id}-p)" mask="url(#${id}-m)" opacity="${opacity}"/>`
  );
}

/** The punched slot for the lanyard clip. */
const slot = () => `<rect x="${CARD.w / 2 - 2 * REM}" y="${0.75 * REM}" width="${4 * REM}" height="${0.75 * REM}" rx="${0.375 * REM}" fill="#000" fill-opacity="0.25"/>`;

function star(cx: number, cy: number, r: number, fill: string) {
  const pts: string[] = [];
  for (let i = 0; i < 10; i++) {
    const rad = i % 2 ? r * 0.45 : r;
    const ang = -Math.PI / 2 + (i * Math.PI) / 5;
    pts.push(`${fx(cx + rad * Math.cos(ang))},${fx(cy + rad * Math.sin(ang))}`);
  }
  return `<polygon points="${pts.join(" ")}" fill="${fill}"/>`;
}

/** As the lanyard does: up to three roles a stripe each, beyond that the rest share one. Executive roles always keep their own. */
function bandsOf(roles: DelegateCard["roles"]) {
  const list = roles.length ? roles : [{ label: "Delegate", tone: "delegate" as const }];
  const exec = list.filter((r) => r.tone === "executive");
  const rest = list.filter((r) => r.tone !== "executive");
  return rest.length <= 3 ? list : [...exec, { label: rest.map((r) => r.label).join(" · "), tone: rest[0].tone }];
}

function bandHeight(roles: DelegateCard["roles"]) {
  const bands = bandsOf(roles);
  if (bands.length === 1) return (bands[0].tone === "executive" ? 3.5 : 3) * REM;
  return bands.reduce((h, r) => h + (r.tone === "executive" ? 2.5 : 1.75) * REM, 0);
}

const BAND_FILL: Record<LanyardTone, { bg: string; ink: string; edge?: string }> = {
  delegate: { bg: COL.navy, ink: COL.paper },
  poster: { bg: COL.cyan, ink: COL.midnight },
  oral: { bg: COL.gold, ink: COL.midnight },
  waitlist: { bg: COL.violet, ink: COL.midnight },
  guest: { bg: COL.ivory, ink: COL.midnight, edge: COL.gold600 },
  committee: { bg: "url(#gold)", ink: COL.midnight },
  executive: { bg: "url(#gold)", ink: COL.midnight, edge: COL.midnight },
};

function roleBands(T: ReturnType<typeof tools>, roles: DelegateCard["roles"], bottom: number) {
  const bands = bandsOf(roles);
  const many = bands.length > 1;
  const total = bandHeight(roles);
  const weights = bands.map((r) => (r.tone === "executive" ? 1.43 : 1));
  const sum = weights.reduce((a, b) => a + b, 0);
  let y = bottom - total;
  const out: string[] = [];
  bands.forEach((r, i) => {
    const h = (total * weights[i]) / sum;
    const fill = BAND_FILL[r.tone];
    out.push(`<rect x="0" y="${fx(y)}" width="${CARD.w}" height="${fx(h)}" fill="${fill.bg}"/>`);
    if (fill.edge) {
      const e = 3 * 1.5625;
      out.push(`<rect x="0" y="${fx(y)}" width="${CARD.w}" height="${fx(e)}" fill="${fill.edge}"/><rect x="0" y="${fx(y + h - e)}" width="${CARD.w}" height="${fx(e)}" fill="${fill.edge}"/>`);
    }
    if (r.tone === "executive") out.push(`<rect x="0" y="${fx(y + 3 * 1.5625)}" width="${CARD.w}" height="1.5" fill="#fff" fill-opacity="0.35"/>`);
    const prev = bands[i - 1];
    if (prev && r.tone !== "executive" && prev.tone !== "executive") {
      out.push(`<rect x="0" y="${fx(y)}" width="${CARD.w}" height="1.5" fill="${r.tone === "committee" ? COL.midnight : "#fff"}" fill-opacity="${r.tone === "committee" ? 0.2 : 0.25}"/>`);
    }
    const exec = r.tone === "executive";
    const size = exec ? (r.label.length > 16 ? 0.8 : 0.95) * REM : many ? 0.7 * REM : 0.875 * REM;
    const spacing = size * (exec ? 0.16 : many ? 0.22 : 0.28);
    const room = CARD.w - 0.75 * REM * 2 - (exec ? 2 * (0.875 * REM + 0.5 * REM) : 0);
    const label = T.fit("Inter Bold", size, r.label.toUpperCase(), room, spacing);
    const lw = T.w("Inter Bold", size, label, spacing);
    out.push(T.t("Inter Bold", (CARD.w - lw) / 2, y, label, { size, fill: fill.ink, spacing, lineHeight: h / size }));
    if (exec) {
      const sr = 0.875 * REM * 0.48;
      const gap = 0.5 * REM + sr;
      out.push(star((CARD.w - lw) / 2 - gap, y + h / 2, sr, COL.midnight), star((CARD.w + lw) / 2 + gap, y + h / 2, sr, COL.midnight));
    }
    y += h;
  });
  return out.join("");
}

function frame(body: string, defs: string, title: string, attrs = "") {
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 ${CARD.w} ${CARD.h}" width="${CARD.w}" height="${CARD.h}"${attrs}>` +
    `<title>${svgText.esc(title)}</title><defs>${GOLD_GRADIENT("gold")}<clipPath id="card"><rect width="${CARD.w}" height="${CARD.h}" rx="31"/></clipPath>${defs}</defs>` +
    `<g clip-path="url(#card)">${body}</g></svg>`
  );
}

/**
 * Fine interlaced waves across an area, as on a banknote: two families of
 * sine lines crossing each other, too fine to copy cleanly.
 */
function guillocheWaves(x: number, y: number, w: number, h: number, colour: string, opacity: number) {
  const lines: string[] = [];
  const rows = 9;
  for (let fam = 0; fam < 2; fam++) {
    for (let i = 0; i < rows; i++) {
      const base = y + ((i + 0.5) / rows) * h;
      const amp = h / rows / (fam ? 1.4 : 1.1);
      const waves = fam ? 5.5 : 4;
      const ph = (i / rows) * Math.PI * (fam ? 3 : 2);
      let d = "";
      for (let k = 0; k <= 160; k++) {
        const px = x + (k / 160) * w;
        const t = (k / 160) * Math.PI * 2 * waves + ph;
        const py = base + amp * Math.sin(t) * (0.75 + 0.25 * Math.cos(3 * t - ph));
        d += `${k ? "L" : "M"}${fx(px)} ${fx(py)}`;
      }
      lines.push(d);
    }
  }
  return `<path d="${lines.join("")}" fill="none" stroke="${colour}" stroke-opacity="${opacity}" stroke-width="0.6"/>`;
}

/** A line of tiny repeated text: reads as a rule unless you look closely. */
function microLine(T: ReturnType<typeof tools>, x: number, top: number, w: number, phrase: string, fill: string, opacity: number) {
  const size = 5.2;
  const unit = T.w("Inter Medium", size, phrase, 0.4);
  const line = phrase.repeat(Math.ceil(w / unit) + 1);
  return `<g clip-path="url(#card)"><svg x="${fx(x)}" y="${fx(top)}" width="${fx(w)}" height="${fx(size * 1.4)}" overflow="hidden">${T.t("Inter Medium", 0, 0, line, { size, fill, opacity, spacing: 0.4, lineHeight: 1.4 })}</svg></g>`;
}

/**
 * The holographic seal: a guilloche rosette with the conference's name
 * printed round it in microtext. In 3D it is overlaid with a foil that
 * shifts colour as the card turns.
 */
function seal(T: ReturnType<typeof tools>, cx: number, cy: number, r: number, year: number, code: string, colour: string) {
  const ros = rosette({ cx, cy, R: r * 0.56, amp: r * 0.16, petals: 12, lines: 10, inner: r * 0.04, steps: 360 });
  const ring = rosette({ cx, cy, R: r * 0.94, amp: r * 0.035, petals: 36, lines: 3, steps: 540 });
  const textR = r * 0.79;
  const phrase = `AUTHENTIC · INSPIRE LINCOLN ${year} · ${code.toUpperCase()} · `;
  const circ = 2 * Math.PI * textR;
  const size = 4.6;
  const spacing = Math.max(0, (circ - T.w("Inter SemiBold", size, phrase)) / Math.max(1, [...phrase].length));
  const at = (d: number) => {
    const a = -Math.PI / 2 + d / textR;
    return { x: cx + textR * Math.cos(a), y: cy + textR * Math.sin(a), t: a + Math.PI / 2 };
  };
  return (
    `<g fill="none" stroke="${colour}" stroke-width="0.55">` +
    `<circle cx="${fx(cx)}" cy="${fx(cy)}" r="${fx(r)}" stroke-opacity="0.55"/>` +
    `<circle cx="${fx(cx)}" cy="${fx(cy)}" r="${fx(r * 0.68)}" stroke-opacity="0.4"/>` +
    `<path d="${ros.join("")}" stroke-opacity="0.5"/><path d="${ring.join("")}" stroke-opacity="0.45"/></g>` +
    svgText.alongPath(certificateAssets(), "Inter SemiBold", size, spacing, phrase, at, colour, 0.7) +
    T.t("Fraunces", cx, cy - 8, String(year), { size: 15, fill: colour, anchor: "middle", opacity: 0.8, lineHeight: 1.1 })
  );
}

const keepsakeLine = (c: DelegateCard) => (c.checkedIn ? `Attended INSPIRE Lincoln ${c.year}` : `INSPIRE Lincoln ${c.year} · Delegate Card`);

/**
 * The front. With `withPhotoSpace` the photo's place is kept even when the
 * picture isn't carried inside (the browser paints it in itself); the root
 * element says where, in data-photo, as "cx cy r".
 */
export function renderDelegateCardFront(c: DelegateCard, img: CardImages, withPhotoSpace = false): string {
  const T = tools();
  const gold = isGoldCard(c.roles);
  let attrs = "";
  let photoAt = "";
  return svgText.drawing({ fonts: "outline" }, () => {
    const pad = 1.5 * REM;
    const inner = CARD.w - pad * 2;
    const out: string[] = [];
    // Header
    const headH = 2.5 * REM + 2.75 * REM + 1.25 * REM;
    out.push(`<rect width="${CARD.w}" height="${CARD.h}" fill="${COL.ivory}"/>`);
    // Security waves behind everything on the white of the card.
    out.push(guillocheWaves(0, headH + 0.375 * REM, CARD.w, CARD.h - headH - 3.5 * REM - bandHeight(c.roles), COL.gold, 0.16));
    out.push(`<rect width="${CARD.w}" height="${fx(headH)}" fill="${gold ? "url(#gold)" : COL.midnight}"/>`);
    out.push(grid(0, 0, CARD.w, headH, gold ? COL.midnight : COL.cyan, gold ? 0.2 : 0.5, "hg"));
    const markH = 2.75 * REM;
    const markW = (markH * 127) / 154;
    out.push(`<image href="${gold ? img.markNavy : img.markWhite}" x="${pad}" y="${2.5 * REM}" width="${fx(markW)}" height="${fx(markH)}"/>`);
    const tx = pad + markW + 0.75 * REM;
    const titleSize = 1.55 * REM;
    const subSize = 0.5 * REM;
    const blockH = titleSize + 0.375 * REM + subSize;
    const top = 2.5 * REM + (markH - blockH) / 2;
    const word = "INSPIRE ";
    out.push(T.t("Fraunces", tx, top, word, { size: titleSize, fill: gold ? COL.midnight : COL.paper }));
    out.push(T.t("Fraunces", tx + T.w("Fraunces", titleSize, word), top, String(c.year), { size: titleSize, fill: gold ? COL.navy : COL.gold }));
    out.push(T.t("Inter SemiBold", tx, top + titleSize + 0.375 * REM, "NATIONAL MEDICAL RESEARCH CONFERENCE", { size: subSize, spacing: subSize * 0.16, fill: gold ? COL.midnight : COL.paper, opacity: gold ? 0.75 : 0.7 }));
    // Foil stripe
    const foilY = headH;
    out.push(
      `<defs><linearGradient id="foil" x1="0" x2="1" y1="0" y2="0.1"><stop offset="0" stop-color="#a5802a"/><stop offset="0.18" stop-color="#e6c97f"/><stop offset="0.26" stop-color="#fff4cf"/><stop offset="0.36" stop-color="#d4af5a"/><stop offset="0.52" stop-color="#a5802a"/><stop offset="0.7" stop-color="#e6c97f"/><stop offset="0.78" stop-color="#fff4cf"/><stop offset="1" stop-color="#a5802a"/></linearGradient></defs>` +
        `<rect y="${fx(foilY)}" width="${CARD.w}" height="${fx(0.375 * REM)}" fill="url(#foil)"/>`,
    );
    // Eyebrow
    let y = foilY + 0.375 * REM + 1.25 * REM;
    const eb = 0.62 * REM;
    const ebSp = eb * 0.18;
    for (const line of T.wrap("Inter SemiBold", eb, keepsakeLine(c).toUpperCase(), inner, 2, ebSp)) {
      out.push(T.t("Inter SemiBold", pad, y, line, { size: eb, spacing: ebSp, fill: COL.gold700, lineHeight: 1.625 }));
      y += eb * 1.625;
    }
    y += 0.75 * REM;
    // Name, detail and photo
    const photoD = 4.75 * REM;
    const col = inner - (img.photo || withPhotoSpace ? photoD + REM + 0.4 * REM : 0);
    // One line if it fits at a good size, otherwise two lines as large as will fit.
    const sizes = [2.05, 1.85, 1.6, 1.4, 1.2].map((r) => r * REM);
    let nameSize = sizes.find((size) => size >= 1.6 * REM && T.w("Fraunces", size, c.name) <= col) ?? 0;
    let lines = [c.name];
    if (!nameSize) {
      for (const size of sizes) {
        nameSize = size;
        lines = T.wrap("Fraunces", size, c.name, col, 2);
        if (lines.every((l) => !l.endsWith("…"))) break;
      }
    }
    const lh = nameSize * 1.05;
    const dSize = 0.875 * REM;
    const logo = img.uniLogo;
    const logoH = 1.5 * REM;
    const logoW = logo ? Math.min(3 * REM, (logoH * logo.w) / logo.h) : 0;
    const dCol = col - (logo ? logoW + 0.5 * REM : 0);
    const dLines = c.detail ? T.wrap("Inter", dSize, c.detail, dCol, 2) : [];
    const dH = dLines.length ? Math.max(dLines.length * dSize * 1.375, logo ? logoH : 0) : 0;
    const colH = lines.length * lh + (dLines.length ? 0.5 * REM + dH : 0);
    const rowH = Math.max(colH, img.photo || withPhotoSpace ? photoD + 0.4 * REM : 0);
    let cy = y + (rowH - colH) / 2;
    for (const l of lines) {
      out.push(T.t("Fraunces", pad, cy, l, { size: nameSize, fill: COL.ink, lineHeight: 1.05 }));
      cy += lh;
    }
    if (dLines.length) {
      cy += 0.5 * REM;
      let dx = pad;
      if (logo) {
        out.push(`<image href="${logo.href}" x="${fx(pad)}" y="${fx(cy + (dH - logoH) / 2)}" width="${fx(logoW)}" height="${fx(logoH)}" preserveAspectRatio="xMidYMid meet"/>`);
        dx += logoW + 0.5 * REM;
      }
      let dy = cy + (dH - dLines.length * dSize * 1.375) / 2;
      for (const l of dLines) {
        out.push(T.t("Inter", dx, dy, l, { size: dSize, fill: COL.slate, lineHeight: 1.375 }));
        dy += dSize * 1.375;
      }
    }
    if (img.photo || withPhotoSpace) {
      const r = photoD / 2;
      const px = CARD.w - pad - r - 0.2 * REM;
      const py = y + rowH / 2;
      photoAt = ` data-photo="${fx(px)} ${fx(py)} ${fx(r)}"`;
      out.push(`<circle cx="${fx(px)}" cy="${fx(py)}" r="${fx(r + 3.1 + 2.35)}" fill="none" stroke="${COL.gold}" stroke-opacity="0.7" stroke-width="4.7"/>`);
      if (img.photo) out.push(
        `<defs><clipPath id="ph"><circle cx="${fx(px)}" cy="${fx(py)}" r="${fx(r)}"/></clipPath></defs>` +
          `<image href="${img.photo}" x="${fx(px - r)}" y="${fx(py - r)}" width="${fx(photoD)}" height="${fx(photoD)}" preserveAspectRatio="xMidYMid slice" clip-path="url(#ph)"/>`,
      );
    }
    // Role bands and the date and venue
    const footH = 3.5 * REM;
    const bandsTop = CARD.h - footH - bandHeight(c.roles);
    const sealR = 40;
    const sealX = CARD.w - pad - sealR;
    const sealY = bandsTop - sealR - 22;
    const sealShown = sealY - sealR > y + rowH + 8;
    if (sealShown) out.push(seal(T, sealX, sealY, sealR, c.year, c.code, COL.gold700));
    out.push(microLine(T, 0, bandsTop - 9, CARD.w, `INSPIRE LINCOLN ${c.year} · DELEGATE CARD · ${c.reference} · `, COL.gold700, 0.75));
    out.push(microLine(T, 0, headH - 9, CARD.w, `NATIONAL MEDICAL RESEARCH CONFERENCE · INSPIRE ${c.year} · `, gold ? COL.midnight : COL.paper, gold ? 0.4 : 0.3));
    attrs = ` data-seal="${sealShown ? `${fx(sealX)} ${fx(sealY)} ${sealR}` : ""}"`;
    out.push(roleBands(T, c.roles, CARD.h - footH));
    const fs = 0.68 * REM;
    out.push(T.t("Inter SemiBold", pad, CARD.h - footH, c.dateLabel, { size: fs, fill: COL.ink, lineHeight: footH / fs }));
    const dateW = T.w("Inter SemiBold", fs, c.dateLabel);
    const venue = T.fit("Inter", fs, c.venue, inner - dateW - 0.75 * REM);
    out.push(T.t("Inter", CARD.w - pad, CARD.h - footH, venue, { size: fs, fill: COL.slate, lineHeight: footH / fs, end: true }));
    out.push(slot());
    return frame(out.join("") + svgText.glyphDefs(), "", `${c.name}: INSPIRE ${c.year} Delegate Card`, attrs + photoAt);
  });
}

/** The QR code as squares, one per dark module, on a white tile. */
function qrModules(text: string, x: number, y: number, size: number, fill: string) {
  const q = QRCode.create(text, { errorCorrectionLevel: "M" });
  const n = q.modules.size;
  const quiet = 1;
  const cell = size / (n + quiet * 2);
  let d = "";
  for (let r = 0; r < n; r++) {
    for (let col = 0; col < n; col++) {
      if (q.modules.get(r, col)) d += `M${fx(x + (col + quiet) * cell)} ${fx(y + (r + quiet) * cell)}h${fx(cell)}v${fx(cell)}h${fx(-cell)}z`;
    }
  }
  return `<rect x="${fx(x)}" y="${fx(y)}" width="${fx(size)}" height="${fx(size)}" fill="#fff"/><path d="${d}" fill="${fill}" shape-rendering="crispEdges"/>`;
}

export function renderDelegateCardBack(c: DelegateCard): string {
  const T = tools();
  const gold = isGoldCard(c.roles);
  const pick = (navy: string, onGold: string) => (gold ? onGold : navy);
  return svgText.drawing({ fonts: "outline" }, () => {
    const out: string[] = [];
    const mid = CARD.w / 2;
    out.push(`<rect width="${CARD.w}" height="${CARD.h}" fill="${gold ? "url(#gold)" : COL.midnight}"/>`);
    out.push(grid(0, 0, CARD.w, CARD.h, gold ? COL.midnight : COL.cyan, gold ? 0.2 : 0.34, "bg"));
    // A guilloche border, as round a banknote.
    const border = guillocheFrame({ x: 16, y: 16, w: CARD.w - 32, h: CARD.h - 32, r: 20, amp: 4.5, lines: 5, waves: 72, steps: 2600 });
    out.push(`<path d="${border.join("")}" fill="none" stroke="${gold ? COL.midnight : COL.gold}" stroke-opacity="${gold ? 0.3 : 0.32}" stroke-width="0.6"/>`);
    let y = 2.75 * REM;
    const k = 0.62 * REM;
    out.push(T.t("Inter SemiBold", mid, y, `SCAN ME · INSPIRE ${c.year}`, { size: k, spacing: k * 0.24, fill: pick(COL.gold, COL.midnight), anchor: "middle" }));
    y += k + 0.375 * REM;
    const s = 0.7 * REM;
    out.push(T.t("Inter", mid, y, "To see this card and connect", { size: s, fill: pick(COL.paper, COL.midnight), opacity: gold ? 0.7 : 0.65, anchor: "middle", lineHeight: 1.375 }));
    y += s * 1.375 + REM;
    // The QR tile
    const tile = CARD.w * 0.8;
    const tx = mid - tile / 2;
    out.push(`<rect x="${fx(tx)}" y="${fx(y)}" width="${fx(tile)}" height="${fx(tile)}" rx="${0.75 * REM}" fill="#fff" stroke="${pick(COL.gold, COL.midnight)}" stroke-opacity="${gold ? 0.5 : 0.6}" stroke-width="3.1"/>`);
    const padQ = 0.625 * REM;
    out.push(qrModules(cardQrText(c.code), tx + padQ, y + padQ, tile - padQ * 2, COL.midnight));
    if (c.checkedIn) {
      const label = "CHECKED IN";
      const ls = 0.65 * REM;
      const sp = ls * 0.16;
      const lw = T.w("Inter Bold", ls, label, sp);
      const bw = lw + REM;
      const bh = ls + 0.5 * REM + 2;
      const bx = tx + tile + 0.75 * REM - bw;
      const by = y + 0.1 * REM;
      out.push(
        `<g transform="rotate(12 ${fx(bx + bw / 2)} ${fx(by + bh / 2)})"><rect x="${fx(bx)}" y="${fx(by)}" width="${fx(bw)}" height="${fx(bh)}" rx="7" fill="#fff" stroke="${COL.success}" stroke-width="3.1"/>` +
          T.t("Inter Bold", bx + bw / 2, by, label, { size: ls, spacing: sp, fill: COL.success, anchor: "middle", lineHeight: bh / ls }) +
          `</g>`,
      );
    }
    y += tile + 0.75 * REM;
    const rs = 0.75 * REM;
    out.push(microLine(T, 40, y - 14, CARD.w - 80, `SCAN TO VERIFY · INSPIRE LINCOLN ${c.year} · `, pick(COL.paper, COL.midnight), 0.35));
    out.push(T.t("Inter Medium", mid, y, c.reference, { size: rs, spacing: rs * 0.16, fill: pick(COL.paper, COL.midnight), opacity: gold ? 0.8 : 0.75, anchor: "middle" }));
    // The words at the foot, from the bottom up.
    const small = 0.66 * REM;
    const bottom = CARD.h - 1.5 * REM;
    out.push(T.t("Inter", mid, bottom - small * 1.5, "The code is a private link. It holds no personal details.", { size: small, fill: pick(COL.paper, COL.midnight), opacity: gold ? 0.7 : 0.6, anchor: "middle", lineHeight: 1.5 }));
    const ms = 0.8 * REM;
    const message = c.checkedIn ? `Checked in at INSPIRE Lincoln ${c.year}. Thank you for being part of the day.` : `Your card from INSPIRE Lincoln ${c.year}. Scan to see it and connect.`;
    const lines = T.wrap("Inter", ms, message, CARD.w - 3 * REM, 3);
    let my = bottom - small * 1.5 - 0.5 * REM - lines.length * ms * 1.375;
    for (const l of lines) {
      out.push(T.t("Inter", mid, my, l, { size: ms, fill: pick(COL.paper, COL.midnight), opacity: gold ? 0.9 : 0.85, anchor: "middle", lineHeight: 1.375 }));
      my += ms * 1.375;
    }
    out.push(slot());
    return frame(out.join("") + svgText.glyphDefs(), "", `${c.name}: INSPIRE ${c.year} Delegate Card, back`);
  });
}
