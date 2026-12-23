/**
 * The security patterns on a certificate, as SVG path data in millimetres:
 * guilloche (fine interlaced waves, as on banknotes) running round a rounded
 * rectangle, rosettes (the same idea round a circle), and the scalloped edge
 * of the seal. Pure functions, so the same certificate is drawn the same way
 * on screen, in 3D and in the PDF.
 */

const f = (n: number) => (Math.round(n * 1000) / 1000).toString();

/**
 * A closed polyline as compact path data: relative moves in hundredths of a
 * millimetre (far finer than any printer), rounded from the true position
 * each time so the error never builds up.
 */
function polyline(pts: [number, number][]): string {
  const q = (n: number) => Math.round(n * 100);
  const g = (n: number) => {
    const v = n / 100;
    return v < 0 ? `-${(-v).toString().replace(/^0\./, ".")}` : v.toString().replace(/^0\./, ".");
  };
  let px = q(pts[0][0]);
  let py = q(pts[0][1]);
  let d = `M${g(px)},${g(py)}l`;
  let first = true;
  for (let i = 1; i < pts.length; i++) {
    const x = q(pts[i][0]);
    const y = q(pts[i][1]);
    const dx = g(x - px);
    const dy = g(y - py);
    d += `${first || dx.startsWith("-") ? "" : " "}${dx}${dy.startsWith("-") ? "" : " "}${dy}`;
    first = false;
    px = x;
    py = y;
  }
  return `${d}z`;
}

type Pt = { p: [number, number]; n: [number, number] };

/** A point on a rounded rectangle's outline, s millimetres from the top-left, with the outward normal. */
function roundedRectPoint(x: number, y: number, w: number, h: number, r: number, s: number): Pt {
  const sw = w - 2 * r;
  const sh = h - 2 * r;
  const arc = (Math.PI / 2) * r;
  const arcPt = (cx: number, cy: number, a: number): Pt => ({ p: [cx + r * Math.cos(a), cy + r * Math.sin(a)], n: [Math.cos(a), Math.sin(a)] });
  const segs: [number, (t: number) => Pt][] = [
    [sw, (t) => ({ p: [x + r + t, y], n: [0, -1] })],
    [arc, (t) => arcPt(x + w - r, y + r, -Math.PI / 2 + t / r)],
    [sh, (t) => ({ p: [x + w, y + r + t], n: [1, 0] })],
    [arc, (t) => arcPt(x + w - r, y + h - r, t / r)],
    [sw, (t) => ({ p: [x + w - r - t, y + h], n: [0, 1] })],
    [arc, (t) => arcPt(x + r, y + h - r, Math.PI / 2 + t / r)],
    [sh, (t) => ({ p: [x, y + h - r - t], n: [-1, 0] })],
    [arc, (t) => arcPt(x + r, y + r, Math.PI + t / r)],
  ];
  for (const [len, at] of segs) {
    if (s <= len) return at(s);
    s -= len;
  }
  return { p: [x + r, y], n: [0, -1] };
}

export interface FrameOpts {
  x: number;
  y: number;
  w: number;
  h: number;
  r: number;
  /** How far each wave swings either side of the outline. */
  amp: number;
  lines: number;
  /** Whole waves round the outline, so the pattern meets itself seamlessly. */
  waves: number;
  /** How much a second, faster wave modulates the first (0 to 1). */
  mod?: number;
  /** Points per line. */
  steps?: number;
}

/** Interlaced waves round a rounded rectangle: one path per line. */
export function guillocheFrame(o: FrameOpts): string[] {
  const mod = o.mod ?? 0.35;
  const per = 2 * (o.w - 2 * o.r) + 2 * (o.h - 2 * o.r) + 2 * Math.PI * o.r;
  const steps = o.steps ?? 2400;
  const out: string[] = [];
  for (let i = 0; i < o.lines; i++) {
    const ph = (i / o.lines) * Math.PI * 2;
    const pts: [number, number][] = [];
    for (let k = 0; k < steps; k++) {
      const s = (k / steps) * per;
      const { p, n } = roundedRectPoint(o.x, o.y, o.w, o.h, o.r, s);
      const th = (s / per) * Math.PI * 2;
      const off = o.amp * Math.sin(o.waves * th + ph) * (1 - mod + mod * Math.cos(3 * o.waves * th - ph));
      pts.push([p[0] + n[0] * off, p[1] + n[1] * off]);
    }
    out.push(polyline(pts));
  }
  return out;
}

export interface RosetteOpts {
  cx: number;
  cy: number;
  R: number;
  amp: number;
  petals: number;
  lines: number;
  inner?: number;
  steps?: number;
}

/** A guilloche rosette: one path per line. */
export function rosette(o: RosetteOpts): string[] {
  const steps = o.steps ?? 720;
  const inner = o.inner ?? 0;
  const out: string[] = [];
  for (let i = 0; i < o.lines; i++) {
    const ph = ((i / o.lines) * (Math.PI * 2)) / o.petals;
    const pts: [number, number][] = [];
    for (let k = 0; k < steps; k++) {
      const t = (k / steps) * Math.PI * 2;
      const r = o.R + o.amp * Math.sin(o.petals * t + ph * o.petals) + inner * Math.cos((o.petals * 2 + 1) * t - ph);
      pts.push([o.cx + r * Math.cos(t), o.cy + r * Math.sin(t)]);
    }
    out.push(polyline(pts));
  }
  return out;
}

/** The scalloped outline of a seal. */
export function scallop(cx: number, cy: number, R: number, n: number, depth: number, steps = 1440): string {
  const pts: [number, number][] = [];
  for (let k = 0; k < steps; k++) {
    const t = (k / steps) * Math.PI * 2;
    const r = R - depth * Math.abs(Math.sin((n * t) / 2));
    pts.push([cx + r * Math.cos(t), cy + r * Math.sin(t)]);
  }
  return polyline(pts);
}

/** A rounded rectangle outline, clockwise from the top-left. */
export function roundedRect(x: number, y: number, w: number, h: number, r: number): string {
  return `M${f(x + r)},${f(y)}H${f(x + w - r)}A${f(r)},${f(r)} 0 0 1 ${f(x + w)},${f(y + r)}V${f(y + h - r)}A${f(r)},${f(r)} 0 0 1 ${f(x + w - r)},${f(y + h)}H${f(x + r)}A${f(r)},${f(r)} 0 0 1 ${f(x)},${f(y + h - r)}V${f(y + r)}A${f(r)},${f(r)} 0 0 1 ${f(x + r)},${f(y)}Z`;
}

/** A circle as a path starting at its left-hand side, clockwise, for text round a seal. */
export function circlePath(cx: number, cy: number, r: number): string {
  return `M${f(cx - r)},${f(cy)}A${f(r)},${f(r)} 0 1 1 ${f(cx + r)},${f(cy)}A${f(r)},${f(r)} 0 1 1 ${f(cx - r)},${f(cy)}`;
}

export { f as fmt };
