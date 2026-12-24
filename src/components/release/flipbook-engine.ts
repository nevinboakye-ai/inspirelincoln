import {
  BackSide,
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  Color,
  DataTexture,
  DirectionalLight,
  FrontSide,
  Group,
  HemisphereLight,
  LinearFilter,
  LinearMipmapLinearFilter,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  NoToneMapping,
  PerspectiveCamera,
  PlaneGeometry,
  Raycaster,
  RGBAFormat,
  SRGBColorSpace,
  Scene,
  Texture,
  Vector2,
  Vector3,
  WebGLRenderer,
} from "three";

/** What scripts/booklet/build.py writes to src/lib/release/booklet.json. */
export interface BookletManifest {
  version: string;
  base: string;
  pages: number;
  aspect: number;
  thumb: { w: number; h: number; cols: number };
  sizes: { m: number; h: number };
  pdf: { name: string; bytes: number };
  contents: { title: string; page: number }[];
}

export type Mode = "read" | "3d";

export interface FlipbookState {
  /** Page indexes (from 0) in view now: one or two. */
  pages: number[];
  zoom: number;
  mode: Mode;
  /** One page at a time (portrait phones). */
  single: boolean;
  atStart: boolean;
  atEnd: boolean;
}

/** How far in you can zoom. */
export const MAX_ZOOM = 4;

// ---- The book's shape ---------------------------------------------------------
/** Paper thickness per leaf, as a share of the page width. Thicker than life so the stack shows when tilted. */
const T = 0.0019;
/** Segments across each leaf: enough for a smooth curl. */
const SEG = 44;
/** How much a turning leaf bends (radians, at the middle of the turn). Under 2, so the tip never passes flat. */
const BEND = 0.85;
/** How quickly a resting leaf rises out of the spine. */
const GUTTER_K = 11;
const GUTTER_NORM = 1 / (1 - Math.exp(-GUTTER_K));
/** Where the vertices sit across a leaf, packed towards the spine where it curves most. */
const US = Array.from({ length: SEG + 1 }, (_, j) => Math.pow(j / SEG, 1.45));

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const easeOut = (t: number) => 1 - Math.pow(1 - t, 3);

/** Where the light comes from, from the viewer's side: a little above and to the right. */
const LIGHT = new Vector3(0.22, 0.4, 1).normalize();
const lightN = new Vector3();

/** Scratch space for one leaf's shape. */
const curve = { x: new Float32Array(SEG + 1), z: new Float32Array(SEG + 1), phi: new Float32Array(SEG + 1) };

/**
 * The shape of a leaf across its width, as seen from the end of the spine:
 * a strip of paper fixed at the spine, where each step across turns by the
 * local angle, so it never stretches. `theta` is how far it has turned (0 lying
 * on the right, π on the left), `dir` which way it bends, and `riseR`/`riseL`
 * how far its flat part sits above the spine on each side, so the leaves of
 * each pile lie one on another and curve down into the spine.
 */
export function leafCurve(
  theta: number,
  dir: number,
  riseR: number,
  riseL: number,
  spineZ: number,
  out = { x: new Float32Array(SEG + 1), z: new Float32Array(SEG + 1), phi: new Float32Array(SEG + 1) },
) {
  const wr = Math.cos(theta / 2) ** 2;
  const gutter = (riseR * wr - riseL * (1 - wr)) * GUTTER_K * GUTTER_NORM;
  const bend = dir * BEND * Math.sin(theta);
  let x = 0;
  let z = spineZ;
  let prevU = 0;
  let prevPhi = 0;
  for (let j = 0; j <= SEG; j++) {
    const u = US[j];
    const phi = theta + bend * (u - 0.5) + gutter * Math.exp(-GUTTER_K * u);
    if (j > 0) {
      // Midpoint rule along the arc.
      const mid = (phi + prevPhi) / 2;
      const du = u - prevU;
      x += Math.cos(mid) * du;
      z += Math.sin(mid) * du;
    }
    prevU = u;
    prevPhi = phi;
    out.x[j] = x;
    out.z[j] = z;
    out.phi[j] = phi;
  }
  return out;
}

/** Leaf thickness and segments, for tests. */
export const LEAF = { T, SEG };

interface Leaf {
  i: number;
  theta: number;
  target: number;
  /** A tween towards target, or null while still or held. */
  tw: { from: number; t0: number; dur: number; ease: (t: number) => number } | null;
  /** The way it bends: +1 with the edge leading, -1 trailing. */
  dir: number;
  held: boolean;
  front: Mesh;
  back: Mesh;
  frontMat: MeshBasicMaterial;
  backMat: MeshBasicMaterial;
  pos: BufferAttribute;
  nor: BufferAttribute;
  col: BufferAttribute;
  /** What it was last drawn with, so unchanged leaves aren't rebuilt. */
  sig: string;
}

interface PageTex {
  tier: "m" | "h";
  tex: Texture;
  used: number;
}

/**
 * The booklet as a real book you can leaf through: drag or tap a page to turn
 * it, swipe on phones, pinch or scroll to zoom, and in 3D mode turn the whole
 * book over in your hands.
 *
 * Built to stay light: it draws only while something moves, sleeps when off
 * screen, shows every page at once from one small contact sheet, then swaps
 * in sharp pages around where you are reading (and only the very sharp ones
 * when you zoom in), keeping a small number in memory at a time.
 */
export class Flipbook {
  private m: BookletManifest;
  private host: HTMLElement;
  private onState: (s: FlipbookState) => void;
  private onReady: () => void;
  private disposed = false;
  private cleanups: (() => void)[] = [];

  private renderer: WebGLRenderer;
  private scene = new Scene();
  private camera = new PerspectiveCamera(30, 1, 0.05, 50);
  private pivot = new Group();
  private book = new Group();
  private leaves: Leaf[] = [];
  private L: number;
  private PH: number;
  private Zs: number;
  private stackR: Mesh;
  private stackL: Mesh;
  private shadow: Mesh;
  private shadowMat: MeshBasicMaterial;
  private key: DirectionalLight;

  // Textures
  private atlas: Texture | null = null;
  private thumbs: Texture[] = [];
  private blank: Texture;
  private loaded = new Map<string, PageTex>();
  private loading = new Set<string>();
  private uploads: { key: string; page: number; tier: "m" | "h"; tex: Texture }[] = [];
  private maxAniso = 1;
  private mCap: number;

  // Where we are
  private s = 0;
  private side: "L" | "R" = "R";
  private single = false;
  private mode: Mode = "read";
  private phone: boolean;
  private reduced: MediaQueryList;

  // View: focus (book offset), zoom and pan, pose
  private focus = { cx: 0.5, w: 1, drag: 0 };
  private focusNow = { cx: 0.5, w: 1 };
  private baseDist = 3;
  private view = { z: 1, x: 0, y: 0 };
  private viewTarget = { z: 1, x: 0, y: 0 };
  private pose = { pitch: 0, yaw: 0 };
  private poseTarget = { pitch: 0, yaw: 0 };
  private poseVel = { pitch: 0, yaw: 0 };
  private tilt = { x: 0, y: 0 };
  private posed3d = { pitch: -0.62, yaw: -0.3 };

  // Drawing
  private running = false;
  private lastFrame = 0;
  private visible = true;
  private lastStateSig = "";
  private readyFired = false;
  private width = 1;
  private height = 1;

  constructor(
    host: HTMLElement,
    manifest: BookletManifest,
    opts: { startPage?: number; onState: (s: FlipbookState) => void; onReady: () => void },
  ) {
    this.host = host;
    this.m = manifest;
    this.onState = opts.onState;
    this.onReady = opts.onReady;
    this.L = Math.ceil(manifest.pages / 2);
    this.PH = manifest.aspect;
    this.Zs = ((this.L + 1) / 2) * T;
    this.reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    this.phone = window.matchMedia("(pointer: coarse)").matches || Math.min(window.innerWidth, window.innerHeight) < 600;
    this.mCap = this.phone ? 8 : 14;

    // Throws when WebGL isn't available; the caller falls back to flat pages.
    this.renderer = new WebGLRenderer({ antialias: true, alpha: true, powerPreference: "high-performance" });
    const r = this.renderer;
    r.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    r.outputColorSpace = SRGBColorSpace;
    r.toneMapping = NoToneMapping;
    r.setClearColor(0x000000, 0);
    this.maxAniso = Math.min(8, r.capabilities.getMaxAnisotropy());
    const canvas = r.domElement;
    Object.assign(canvas.style, { display: "block", width: "100%", height: "100%", userSelect: "none", outline: "none" });
    canvas.style.setProperty("-webkit-tap-highlight-color", "transparent");
    canvas.setAttribute("aria-hidden", "true");
    host.appendChild(canvas);
    this.cleanups.push(() => {
      r.dispose();
      canvas.remove();
    });

    // Light: soft all round, with a key light from the front and above, so a
    // page facing you shows its true colours and a curling page shades naturally.
    this.scene.add(new HemisphereLight(0xffffff, 0xc9d2e0, 1.15));
    this.key = new DirectionalLight(0xfffaf2, 2.2);
    this.key.position.set(0.25, 0.55, 1);
    this.scene.add(this.key);

    this.scene.add(this.pivot);
    this.pivot.add(this.book);
    this.book.position.z = -this.Zs;

    this.blank = new DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1, RGBAFormat);
    this.blank.colorSpace = SRGBColorSpace;
    this.blank.needsUpdate = true;

    this.buildLeaves();
    const stackMat = new MeshStandardMaterial({ color: new Color("#e9e4d8"), roughness: 0.92 });
    this.stackR = new Mesh(new BoxGeometry(1, 1, 1), stackMat);
    this.stackL = new Mesh(new BoxGeometry(1, 1, 1), stackMat);
    this.book.add(this.stackR, this.stackL);

    // A soft shadow under the book.
    const sc = document.createElement("canvas");
    sc.width = 128;
    sc.height = 128;
    const g = sc.getContext("2d")!;
    const grad = g.createRadialGradient(64, 64, 10, 64, 64, 64);
    grad.addColorStop(0, "rgba(0,0,0,0.5)");
    grad.addColorStop(0.55, "rgba(0,0,0,0.22)");
    grad.addColorStop(1, "rgba(0,0,0,0)");
    g.fillStyle = grad;
    g.fillRect(0, 0, 128, 128);
    const st = new CanvasTexture(sc);
    this.shadowMat = new MeshBasicMaterial({ map: st, transparent: true, depthWrite: false, opacity: 0.6 });
    this.shadow = new Mesh(new PlaneGeometry(1, 1), this.shadowMat);
    this.shadow.position.z = -0.02;
    this.shadow.renderOrder = -1;
    this.book.add(this.shadow);
    this.cleanups.push(() => {
      st.dispose();
      this.shadowMat.dispose();
      this.shadow.geometry.dispose();
      stackMat.dispose();
      this.stackR.geometry.dispose();
      this.stackL.geometry.dispose();
      this.blank.dispose();
      for (const l of this.leaves) {
        l.front.geometry.dispose();
        l.back.geometry.dispose();
        l.frontMat.dispose();
        l.backMat.dispose();
      }
      for (const t of this.thumbs) t.dispose();
      this.atlas?.dispose();
      for (const p of this.loaded.values()) p.tex.dispose();
      for (const u of this.uploads) u.tex.dispose();
    });

    // Start where asked (a shared link to a page).
    const start = clamp(Math.round(opts.startPage ?? 0), 0, this.m.pages - 1);
    this.resize();
    this.jumpTo(start);

    this.listen();
    this.loadAtlas();
  }

  // ---- Public controls ------------------------------------------------------------

  next() {
    if (this.view.z > 1.02) this.resetZoom();
    if (this.single && this.s > 0 && this.s < this.L && this.side === "L") {
      this.side = "R";
      this.refocus();
      return;
    }
    if (this.s >= this.L) return;
    this.turn(this.s, true, -1);
    this.s += 1;
    this.side = "L";
    this.refocus();
  }

  prev() {
    if (this.view.z > 1.02) this.resetZoom();
    if (this.single && this.s > 0 && this.s < this.L && this.side === "R") {
      this.side = "L";
      this.refocus();
      return;
    }
    if (this.s <= 0) return;
    this.s -= 1;
    this.turn(this.s, false, -1);
    this.side = "R";
    this.refocus();
  }

  /** Leafs through to a page, fanning the pages over on the way. */
  goTo(page: number) {
    page = clamp(Math.round(page), 0, this.m.pages - 1);
    const { s, side } = this.placeOf(page);
    if (this.view.z > 1.02) this.resetZoom();
    const from = this.s;
    if (s !== from) {
      const lo = Math.min(s, from);
      const hi = Math.max(s, from);
      const count = hi - lo;
      const stagger = Math.min(0.07, 0.55 / count);
      for (let k = 0; k < count; k++) {
        const i = s > from ? lo + k : hi - 1 - k;
        this.turn(i, s > from, -1, k * stagger, count > 3 ? 0.62 : 0.78);
      }
      this.s = s;
    }
    this.side = side;
    this.refocus();
  }

  setMode(mode: Mode) {
    if (mode === this.mode) return;
    if (this.mode === "3d") this.posed3d = { ...this.poseTarget };
    this.mode = mode;
    this.resetZoom();
    if (mode === "3d") this.poseTarget = { ...this.posed3d };
    else this.poseTarget = { pitch: 0, yaw: 0 };
    this.poseVel = { pitch: 0, yaw: 0 };
    this.updateTouchAction();
    this.refocus();
  }

  zoomBy(f: number) {
    this.zoomAt(f, 0, 0);
  }

  resetView() {
    this.resetZoom();
    if (this.mode === "3d") this.poseTarget = { pitch: -0.62, yaw: -0.3 };
    this.wake();
  }

  dispose() {
    this.disposed = true;
    for (const c of this.cleanups.splice(0)) c();
  }

  // ---- Leaves ---------------------------------------------------------------------

  private buildLeaves() {
    const n = SEG + 1;
    const idx: number[] = [];
    for (let j = 0; j < SEG; j++) {
      const a = j * 2;
      idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
    }
    for (let i = 0; i < this.L; i++) {
      const pos = new BufferAttribute(new Float32Array(n * 2 * 3), 3);
      const nor = new BufferAttribute(new Float32Array(n * 2 * 3), 3);
      const col = new BufferAttribute(new Float32Array(n * 2 * 3), 3);
      const uvF = new Float32Array(n * 2 * 2);
      const uvB = new Float32Array(n * 2 * 2);
      for (let j = 0; j < n; j++) {
        const u = US[j];
        // Bottom then top vertex at each step across.
        uvF.set([u, 0, u, 1], j * 4);
        uvB.set([1 - u, 0, 1 - u, 1], j * 4);
      }
      const make = (uv: Float32Array) => {
        const g = new BufferGeometry();
        g.setAttribute("position", pos);
        g.setAttribute("normal", nor);
        g.setAttribute("color", col);
        g.setAttribute("uv", new BufferAttribute(uv, 2));
        g.setIndex(idx);
        return g;
      };
      // Unlit, so a page facing you shows exactly the colours of the PDF. The
      // shading of a curling or tilted page comes from the vertex colours.
      const mat = (side: typeof FrontSide | typeof BackSide) => new MeshBasicMaterial({ map: this.blank, vertexColors: true, side });
      const frontMat = mat(FrontSide);
      const backMat = mat(BackSide);
      const front = new Mesh(make(uvF), frontMat);
      const back = new Mesh(make(uvB), backMat);
      // The shape changes every frame it turns, so its bounds can't be trusted for culling.
      front.frustumCulled = false;
      back.frustumCulled = false;
      this.book.add(front, back);
      const l: Leaf = { i, theta: 0, target: 0, tw: null, dir: -1, held: false, front, back, frontMat, backMat, pos, nor, col, sig: "" };
      this.leaves.push(l);
    }
  }

  /** Sets a leaf turning: forward (over to the left) or back. */
  private turn(i: number, forward: boolean, dir: number, delay = 0, speed = 1) {
    const l = this.leaves[i];
    if (!l) return;
    const target = forward ? Math.PI : 0;
    l.held = false;
    l.dir = forward ? dir : -dir;
    this.tweenTo(l, target, delay, speed, easeInOut);
  }

  private tweenTo(l: Leaf, target: number, delay = 0, speed = 1, ease = easeInOut) {
    l.target = target;
    const dist = Math.abs(target - l.theta) / Math.PI;
    if (dist < 1e-4) {
      l.theta = target;
      l.tw = null;
      return;
    }
    const busy = this.leaves.filter((x) => x.tw).length;
    const base = this.reduced.matches ? 0.16 : 0.82 / speed / (1 + Math.min(busy, 6) * 0.12);
    l.tw = { from: l.theta, t0: performance.now() + delay * 1000, dur: Math.max(0.18, base * Math.sqrt(dist)) * 1000, ease };
    this.wake();
  }

  /** Where a page lives: how many leaves are turned to show it, and on which side. */
  private placeOf(page: number): { s: number; side: "L" | "R" } {
    if (page % 2 === 0) return { s: page / 2, side: "R" };
    return { s: (page + 1) / 2, side: "L" };
  }

  /** Snap straight to a page, with no turning (on first load). */
  private jumpTo(page: number) {
    const { s, side } = this.placeOf(page);
    this.s = s;
    this.side = side;
    for (const l of this.leaves) {
      l.theta = l.target = l.i < s ? Math.PI : 0;
      l.tw = null;
    }
    this.refocus(true);
  }

  /** Pages in view, from 0. */
  private pagesInView(): number[] {
    const last = this.m.pages - 1;
    if (this.s <= 0) return [0];
    if (this.s >= this.L) return [Math.min(last, 2 * this.L - 1)];
    const left = 2 * this.s - 1;
    const right = Math.min(last, 2 * this.s);
    if (this.single) return [this.side === "L" ? left : right];
    return right > left ? [left, right] : [left];
  }

  /** What to frame: the cover alone, the back alone, the whole spread, or (on phones) one page. */
  private refocus(snap = false) {
    let cx = 0;
    let w = 2;
    if (this.s <= 0) {
      cx = 0.5;
      w = 1;
    } else if (this.s >= this.L) {
      cx = -0.5;
      w = 1;
    } else if (this.single && this.mode === "read") {
      // In 3D the whole open book stays in view, even on a phone.
      cx = this.side === "R" ? 0.5 : -0.5;
      w = 1;
    }
    this.focus.cx = cx;
    this.focus.w = w;
    if (snap) this.focusNow = { cx, w };
    this.fitCamera();
    this.emit();
    this.wake();
  }

  // ---- Shape ------------------------------------------------------------------------

  /** The rest height of a leaf's flat part on each side, from the spine. */
  private restRise(i: number) {
    return { r: (this.L - i) * T - this.Zs, l: (i + 1) * T - this.Zs };
  }

  /**
   * Bends one leaf to its angle. The leaf is a strip of paper fixed at the
   * spine: each step across turns by the local angle, so it never stretches.
   */
  private shapeLeaf(l: Leaf, shade: Float32Array | null, gutterOn: boolean) {
    const rise = this.restRise(l.i);
    leafCurve(l.theta, l.dir, rise.r, rise.l, this.Zs, curve);
    const pos = l.pos.array as Float32Array;
    const nor = l.nor.array as Float32Array;
    const col = l.col.array as Float32Array;
    const h = this.PH / 2;
    for (let j = 0; j <= SEG; j++) {
      const u = US[j];
      const x = curve.x[j];
      const z = curve.z[j];
      const phi = curve.phi[j];
      const nx = -Math.sin(phi);
      const nz = Math.cos(phi);
      const o = j * 6;
      pos[o] = x;
      pos[o + 1] = -h;
      pos[o + 2] = z;
      pos[o + 3] = x;
      pos[o + 4] = h;
      pos[o + 5] = z;
      nor[o] = nx;
      nor[o + 1] = 0;
      nor[o + 2] = nz;
      nor[o + 3] = nx;
      nor[o + 4] = 0;
      nor[o + 5] = nz;
      // Light: full strength on a page facing you (so it matches the PDF
      // exactly), darker as it curls or tilts away. Never brighter than the print.
      lightN.set(nx, 0, nz).applyQuaternion(this.pivot.quaternion);
      const f = Math.abs(lightN.dot(LIGHT)) / LIGHT.z;
      const lit = Math.min(1, 0.6 + 0.4 * f);
      // A soft shadow into the gutter of an open book, and whatever a turning page casts.
      const gut = gutterOn ? 1 - 0.14 * Math.exp(-u * 18) - 0.03 * Math.exp(-u * 5) : 1;
      const c = lit * gut * (shade ? 1 - shade[j] : 1);
      col[o] = col[o + 1] = col[o + 2] = c;
      col[o + 3] = col[o + 4] = col[o + 5] = c;
    }
    l.pos.needsUpdate = true;
    l.nor.needsUpdate = true;
    l.col.needsUpdate = true;
  }

  /** The shadow a lifted leaf casts on the page under it, along that page. */
  private castShade(onRight: boolean, movers: Leaf[]): Float32Array | null {
    let out: Float32Array | null = null;
    for (const m of movers) {
      // How far out over this side its edge reaches, and how high it is.
      const th = m.theta;
      const over = onRight ? Math.cos(th) : -Math.cos(th);
      const lift = Math.sin(th);
      if (lift < 0.01) continue;
      const reach = clamp(over, 0, 1);
      out ??= new Float32Array(SEG + 1);
      for (let j = 0; j <= SEG; j++) {
        const u = US[j];
        // Darker right under the edge of the lifted page, softer with height.
        const d = u - reach;
        const under = u <= reach ? 0.16 + 0.1 * (u / Math.max(0.05, reach)) : 0.26 * Math.exp(-(d * d) / (0.012 + 0.09 * lift));
        out[j] = Math.max(out[j], under * Math.min(1, lift * 2.2));
      }
    }
    return out;
  }

  // ---- Textures ---------------------------------------------------------------------

  private url(page: number, tier: "m" | "h") {
    return `${this.m.base}/${tier}/${String(page + 1).padStart(2, "0")}.webp`;
  }

  private loadImage(src: string, priority: "high" | "low" = "high") {
    return new Promise<HTMLImageElement>((resolve, reject) => {
      const img = new Image();
      img.decoding = "async";
      (img as HTMLImageElement & { fetchPriority?: string }).fetchPriority = priority;
      img.onload = () => {
        img.decode().then(() => resolve(img), () => resolve(img));
      };
      img.onerror = () => reject(new Error(`Could not load ${src}`));
      img.src = src;
    });
  }

  /**
   * The picture drawn onto a canvas of exactly the size it was made at, for the GPU.
   * iPhone Safari can send a picture to WebGL at a different size from the one it
   * reports, which showed only the top left of a page, stretched to fill it (the cover
   * lost its right side and its bottom lines). A canvas has one size, so it can't.
   */
  private toCanvas(img: HTMLImageElement, w: number, h: number) {
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    const g = c.getContext("2d");
    if (!g) throw new Error("No 2D canvas");
    g.drawImage(img, 0, 0, w, h);
    return c;
  }

  private async loadAtlas() {
    try {
      const img = await this.loadImage(`${this.m.base}/thumbs.webp`);
      if (this.disposed) return;
      const { w, h, cols } = this.m.thumb;
      const rows = Math.ceil(this.m.pages / cols);
      const W = w * cols;
      const H = h * rows;
      const atlas = new Texture(this.toCanvas(img, W, H));
      atlas.colorSpace = SRGBColorSpace;
      atlas.generateMipmaps = false;
      atlas.minFilter = LinearFilter;
      atlas.magFilter = LinearFilter;
      atlas.needsUpdate = true;
      this.atlas = atlas;
      for (let p = 0; p < this.m.pages; p++) {
        // Each page's own corner of the contact sheet, one source on the GPU.
        const t = atlas.clone();
        const inset = 0.5;
        t.repeat.set((w - inset * 2) / W, (h - inset * 2) / H);
        t.offset.set(((p % cols) * w + inset) / W, 1 - (Math.floor(p / cols) + 1) * h / H + inset / H);
        t.needsUpdate = true;
        this.thumbs.push(t);
      }
      this.renderer.initTexture(atlas);
      for (let p = 0; p < this.m.pages; p++) this.applyTexture(p);
    } catch {
      // Without the contact sheet, pages still load one by one.
    }
    this.wake();
    this.schedule();
    // Show the book once the pages in view are sharp. The cover stays up, crisp,
    // until then; on a very slow connection, show the book anyway after a while.
    window.setTimeout(() => this.fireReady(), 8000);
  }

  private fireReady() {
    if (this.readyFired || this.disposed) return;
    this.readyFired = true;
    this.renderer.render(this.scene, this.camera);
    this.onReady();
  }

  /** Which sharpness each page needs right now: sharp ones only when zoomed in that far. */
  private needsHigh() {
    const pagePx = (this.height * this.renderer.getPixelRatio() * this.viewTarget.z * this.PH) / (this.visibleHeight() || 1);
    return pagePx > this.m.sizes.m * this.PH * 1.15;
  }

  /** The height of the world in view at the book, unzoomed, for working out sharpness. */
  private visibleHeight() {
    return 2 * Math.tan((this.camera.fov * Math.PI) / 360) * this.baseDist;
  }

  /** Decides what to fetch next, nearest the reader first. */
  private schedule() {
    if (this.disposed) return;
    const inView = this.pagesInView();
    const wanted: { page: number; tier: "m" | "h" }[] = [];
    const movers = this.leaves.filter((l) => l.tw || l.held);
    const now = new Set<number>(inView);
    for (const l of movers) {
      now.add(2 * l.i);
      if (2 * l.i + 1 < this.m.pages) now.add(2 * l.i + 1);
    }
    // Pages under the ones in view, so a turn reveals sharp pages.
    for (const p of inView) {
      for (const q of [p - 2, p - 1, p + 1, p + 2]) if (q >= 0 && q < this.m.pages) now.add(q);
    }
    for (const p of now) wanted.push({ page: p, tier: "m" });
    // Then outwards, in reading order first.
    for (let d = 3; d <= (this.phone ? 4 : 6); d++) {
      for (const q of [inView[inView.length - 1] + d, inView[0] - d]) if (q >= 0 && q < this.m.pages) wanted.push({ page: q, tier: "m" });
    }
    if (this.needsHigh()) for (const p of inView) wanted.unshift({ page: p, tier: "h" });

    const active = this.loading.size;
    let slots = Math.max(0, 3 - active);
    for (const w of wanted) {
      if (!slots) break;
      const key = `${w.tier}:${w.page}`;
      if (this.loaded.has(key) || this.loading.has(key) || this.uploads.some((u) => u.key === key)) continue;
      if (w.tier === "m" && this.loaded.has(`h:${w.page}`)) continue;
      slots--;
      this.fetchPage(w.page, w.tier, now.has(w.page));
    }
    this.evict(new Set(wanted.map((w) => `${w.tier}:${w.page}`)), inView);
  }

  private async fetchPage(page: number, tier: "m" | "h", urgent: boolean) {
    const key = `${tier}:${page}`;
    this.loading.add(key);
    try {
      const img = await this.loadImage(this.url(page, tier), urgent ? "high" : "low");
      if (this.disposed) return;
      const pw = this.m.sizes[tier];
      const tex = new Texture(this.toCanvas(img, pw, Math.round(pw * this.PH)));
      tex.colorSpace = SRGBColorSpace;
      tex.anisotropy = this.maxAniso;
      tex.minFilter = LinearMipmapLinearFilter;
      tex.magFilter = LinearFilter;
      tex.generateMipmaps = true;
      tex.needsUpdate = true;
      this.uploads.push({ key, page, tier, tex });
      // Ready for the GPU: no longer loading, and not fetched again.
      this.loading.delete(key);
      this.wake();
    } catch {
      // Try again on the next schedule.
    } finally {
      this.loading.delete(key);
      if (!this.disposed) window.setTimeout(() => this.schedule(), 0);
    }
  }

  /** Sends one waiting page to the GPU per frame, so frames never stall. */
  private uploadOne() {
    const u = this.uploads.shift();
    if (!u) return false;
    if (this.loaded.has(u.key)) {
      u.tex.dispose();
      return true;
    }
    this.renderer.initTexture(u.tex);
    this.loaded.set(u.key, { tier: u.tier, tex: u.tex, used: performance.now() });
    this.applyTexture(u.page);
    // Once the pages in view are sharp, the book can be shown.
    if (!this.readyFired && this.pagesInView().every((p) => this.loaded.has(`m:${p}`) || this.loaded.has(`h:${p}`))) this.fireReady();
    return true;
  }

  private applyTexture(page: number) {
    const l = this.leaves[Math.floor(page / 2)];
    if (!l) return;
    const mat = page % 2 === 0 ? l.frontMat : l.backMat;
    const best = this.loaded.get(`h:${page}`) ?? this.loaded.get(`m:${page}`);
    if (best) best.used = performance.now();
    const tex = best?.tex ?? this.thumbs[page] ?? this.blank;
    if (mat.map !== tex) {
      mat.map = tex;
      this.wake();
    }
  }

  /** Lets go of pages far from where they're reading, keeping memory low on phones. */
  private evict(wanted: Set<string>, inView: number[]) {
    const ms = [...this.loaded.entries()].filter(([k]) => k.startsWith("m:"));
    if (ms.length > this.mCap) {
      const centre = inView[0];
      // The covers and the first spread stay, so leafing back to the start is always sharp.
      const pinned = new Set([0, 1, 2, this.m.pages - 1]);
      const spare = ms
        .filter(([k]) => !wanted.has(k) && !pinned.has(+k.slice(2)))
        .sort((a, b) => Math.abs(+b[0].slice(2) - centre) - Math.abs(+a[0].slice(2) - centre));
      for (const [k, v] of spare.slice(0, ms.length - this.mCap)) this.drop(k, v);
    }
    // Very sharp pages only while they're in view.
    for (const [k, v] of this.loaded) {
      if (k.startsWith("h:") && !inView.includes(+k.slice(2)) && !wanted.has(k)) this.drop(k, v);
    }
  }

  private drop(key: string, v: PageTex) {
    this.loaded.delete(key);
    this.applyTexture(+key.slice(2));
    v.tex.dispose();
  }

  // ---- Camera ---------------------------------------------------------------------

  private fitCamera() {
    const tanHalf = Math.tan((this.camera.fov * Math.PI) / 360);
    const aspect = this.width / this.height;
    const three = this.mode === "3d";
    const mH = three ? 1.5 : this.phone ? 1.04 : 1.1;
    const mW = three ? 1.35 : this.phone ? 1.03 : 1.08;
    const w = this.focusNow.w;
    this.baseDist = Math.max((this.PH * mH) / 2 / tanHalf, (w * mW) / 2 / tanHalf / aspect);
  }

  private resize() {
    const w = this.host.clientWidth || 1;
    const h = this.host.clientHeight || 1;
    this.width = w;
    this.height = h;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    // Portrait screens read one page at a time.
    const single = w / h < 1.05;
    if (single !== this.single) {
      this.single = single;
      this.refocus();
    }
    this.fitCamera();
    this.placeCamera();
    this.renderer.render(this.scene, this.camera);
    this.wake();
  }

  private placeCamera() {
    this.camera.position.set(this.view.x, this.view.y, this.baseDist / this.view.z);
    this.camera.lookAt(this.view.x, this.view.y, 0);
  }

  private resetZoom() {
    this.viewTarget = { z: 1, x: 0, y: 0 };
    this.emit();
    this.wake();
  }

  private clampPan() {
    const tanHalf = Math.tan((this.camera.fov * Math.PI) / 360);
    const z = this.viewTarget.z;
    const halfW = (this.focusNow.w / 2) * 1.05;
    const halfH = (this.PH / 2) * 1.05;
    const viewHalfH = (this.baseDist / z) * tanHalf;
    const viewHalfW = viewHalfH * this.camera.aspect;
    const sx = Math.max(0, halfW - viewHalfW);
    const sy = Math.max(0, halfH - viewHalfH);
    this.viewTarget.x = clamp(this.viewTarget.x, -sx, sx);
    this.viewTarget.y = clamp(this.viewTarget.y, -sy, sy);
  }

  /** Zooms by `factor`, keeping the point under (nx, ny) (-1 to 1, up is +) where it is. */
  private zoomAt(factor: number, nx: number, ny: number) {
    const t = this.viewTarget;
    const next = clamp(t.z * factor, 1, MAX_ZOOM);
    if (Math.abs(next - t.z) < 1e-4) return;
    const tanHalf = Math.tan((this.camera.fov * Math.PI) / 360);
    const d0 = this.baseDist / t.z;
    const d1 = this.baseDist / next;
    const wx = t.x + nx * d0 * tanHalf * this.camera.aspect;
    const wy = t.y + ny * d0 * tanHalf;
    t.x = wx - nx * d1 * tanHalf * this.camera.aspect;
    t.y = wy - ny * d1 * tanHalf;
    t.z = next;
    if (next <= 1.001) {
      t.x = 0;
      t.y = 0;
    }
    this.clampPan();
    this.updateTouchAction();
    this.emit();
    this.wake();
    this.schedule();
  }

  private panBy(dxPx: number, dyPx: number) {
    const tanHalf = Math.tan((this.camera.fov * Math.PI) / 360);
    const worldPerPx = (2 * (this.baseDist / this.viewTarget.z) * tanHalf) / this.height;
    this.viewTarget.x -= dxPx * worldPerPx;
    this.viewTarget.y += dyPx * worldPerPx;
    this.clampPan();
    // Panning follows the finger exactly.
    this.view.x = this.viewTarget.x;
    this.view.y = this.viewTarget.y;
    this.wake();
  }

  // ---- Input ------------------------------------------------------------------------

  private updateTouchAction() {
    const free = this.mode === "read" && this.viewTarget.z <= 1.01;
    // Up and down still scrolls the page past the book, unless zoomed in or in 3D.
    this.renderer.domElement.style.touchAction = free ? "pan-y" : "none";
    this.renderer.domElement.style.cursor = this.mode === "3d" ? "grab" : free ? "pointer" : "move";
  }

  /** Where a point on screen lands on the book, in the book's own units (x from the spine). */
  private hit(clientX: number, clientY: number) {
    const r = this.renderer.domElement.getBoundingClientRect();
    const ndc = new Vector2(((clientX - r.left) / r.width) * 2 - 1, -((clientY - r.top) / r.height) * 2 + 1);
    const ray = new Raycaster();
    ray.setFromCamera(ndc, this.camera);
    this.book.updateWorldMatrix(true, false);
    const inv = new Matrix4().copy(this.book.matrixWorld).invert();
    const o = ray.ray.origin.clone().applyMatrix4(inv);
    const d = ray.ray.direction.clone().transformDirection(inv);
    if (Math.abs(d.z) < 1e-6) return null;
    const t = (this.Zs - o.z) / d.z;
    if (t < 0) return null;
    const p = o.add(d.multiplyScalar(t));
    return { x: p.x, y: p.y, onPage: Math.abs(p.y) <= this.PH / 2 && Math.abs(p.x) <= 1.02 };
  }

  private listen() {
    const canvas = this.renderer.domElement;
    const pointers = new Map<number, { x: number; y: number }>();
    type Gesture =
      | { kind: "pending"; x0: number; y0: number; t0: number; hx: number | null }
      | { kind: "turn"; leaf: Leaf; forward: boolean; reach: number; samples: { x: number; t: number }[]; x0: number }
      | { kind: "swipe"; x0: number; dx: number }
      | { kind: "pan"; x: number; y: number }
      | { kind: "orbit"; x: number; y: number; samples: { x: number; y: number; t: number }[] }
      | { kind: "pinch"; d: number; cx: number; cy: number }
      | { kind: "none" };
    let g: Gesture = { kind: "none" };
    const ndcOf = (x: number, y: number) => {
      const r = canvas.getBoundingClientRect();
      return { nx: ((x - r.left) / r.width) * 2 - 1, ny: -(((y - r.top) / r.height) * 2 - 1) };
    };
    const pinchInfo = () => {
      const [a, b] = [...pointers.values()];
      return { d: Math.hypot(a.x - b.x, a.y - b.y), cx: (a.x + b.x) / 2, cy: (a.y + b.y) / 2 };
    };

    const releaseTurn = (gt: Extract<Gesture, { kind: "turn" }>, cancel = false) => {
      const l = gt.leaf;
      l.held = false;
      // Speed over the last moment, in page widths a second.
      const s = gt.samples;
      let v = 0;
      if (s.length >= 2) {
        const a = s[0];
        const b = s[s.length - 1];
        if (b.t - a.t > 5) v = (b.x - a.x) / ((b.t - a.t) / 1000);
      }
      let commit = false;
      if (!cancel) {
        if (gt.forward) commit = v < -0.9 || (l.theta > Math.PI / 2 && v < 0.9);
        else commit = v > 0.9 || (l.theta < Math.PI / 2 && v > -0.9);
      }
      if (gt.forward) {
        if (commit) {
          this.s = l.i + 1;
          this.side = "L";
        }
        this.tweenTo(l, commit ? Math.PI : 0, 0, 1.25, easeOut);
      } else {
        if (commit) {
          this.s = l.i;
          this.side = "R";
        }
        this.tweenTo(l, commit ? 0 : Math.PI, 0, 1.25, easeOut);
      }
      this.refocus();
      this.schedule();
    };

    const startGesture = (dx: number, dy: number, x: number, y: number) => {
      const p = g as Extract<Gesture, { kind: "pending" }>;
      if (this.mode === "3d") {
        g = { kind: "orbit", x, y, samples: [{ x, y, t: performance.now() }] };
        return;
      }
      if (this.viewTarget.z > 1.01) {
        g = { kind: "pan", x, y };
        return;
      }
      if (Math.abs(dy) > Math.abs(dx)) {
        g = { kind: "none" };
        return;
      }
      const goingNext = dx < 0;
      // Which leaf the finger can take hold of, if any.
      let leaf: Leaf | null = null;
      let forward = true;
      if (this.single) {
        const inMiddle = this.s > 0 && this.s < this.L;
        if (goingNext && !(inMiddle && this.side === "L") && this.s < this.L) leaf = this.leaves[this.s];
        else if (!goingNext && !(inMiddle && this.side === "R") && this.s > 0) {
          leaf = this.leaves[this.s - 1];
          forward = false;
        }
      } else if (p.hx !== null) {
        if (p.hx >= 0 && this.s < this.L) leaf = this.leaves[this.s];
        else if (p.hx < 0 && this.s > 0) {
          leaf = this.leaves[this.s - 1];
          forward = false;
        }
        if (leaf && forward !== goingNext) leaf = null;
      }
      const restAngle = forward ? 0 : Math.PI;
      if (leaf && !leaf.held && Math.abs(leaf.theta - restAngle) < 0.12) {
        leaf.held = true;
        leaf.tw = null;
        leaf.dir = forward ? 1 : -1;
        const reach = Math.max(0.35, Math.abs(p.hx ?? (forward ? 0.85 : -0.85)));
        g = { kind: "turn", leaf, forward, reach, samples: [], x0: p.x0 };
        return;
      }
      g = { kind: "swipe", x0: p.x0, dx: 0 };
    };

    const onDown = (e: PointerEvent) => {
      if (e.button !== 0 && e.pointerType === "mouse") return;
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      try {
        canvas.setPointerCapture(e.pointerId);
      } catch {}
      if (pointers.size === 2) {
        if (g.kind === "turn") releaseTurn(g, true);
        const pi = pinchInfo();
        g = { kind: "pinch", ...pi };
        return;
      }
      if (pointers.size > 2) return;
      const h = this.hit(e.clientX, e.clientY);
      g = { kind: "pending", x0: e.clientX, y0: e.clientY, t0: performance.now(), hx: h?.onPage ? h.x : null };
    };

    const onMove = (e: PointerEvent) => {
      // A gentle tilt towards the pointer on desktop, so the book feels alive.
      if (e.pointerType === "mouse" && this.mode === "read" && !pointers.size) {
        const { nx, ny } = ndcOf(e.clientX, e.clientY);
        this.tilt = { x: clamp(nx, -1, 1), y: clamp(ny, -1, 1) };
        this.wake();
      }
      if (!pointers.has(e.pointerId)) return;
      const prev = pointers.get(e.pointerId)!;
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (g.kind === "pinch") {
        if (pointers.size < 2) return;
        const pi = pinchInfo();
        const { nx, ny } = ndcOf(pi.cx, pi.cy);
        this.zoomAt(pi.d / Math.max(1, g.d), nx, ny);
        if (this.viewTarget.z > 1.01) this.panBy(pi.cx - g.cx, pi.cy - g.cy);
        g = { kind: "pinch", ...pi };
        return;
      }
      if (g.kind === "pending") {
        const dx = e.clientX - g.x0;
        const dy = e.clientY - g.y0;
        if (Math.hypot(dx, dy) < (e.pointerType === "mouse" ? 4 : 8)) return;
        startGesture(dx, dy, e.clientX, e.clientY);
      }
      if (g.kind === "turn") {
        const h = this.hit(e.clientX, e.clientY);
        let x: number;
        if (h) x = h.x;
        else {
          // Off the book's plane (rare): go by distance moved on screen.
          const r = canvas.getBoundingClientRect();
          x = (g.forward ? g.reach : -g.reach) + ((e.clientX - g.x0) / r.width) * 2 * this.focusNow.w;
        }
        g.leaf.theta = Math.acos(clamp(x / g.reach, -1, 1));
        const t = performance.now();
        g.samples.push({ x, t });
        while (g.samples.length > 2 && t - g.samples[0].t > 90) g.samples.shift();
        this.wake();
      } else if (g.kind === "swipe") {
        g.dx = e.clientX - g.x0;
        // The book follows the finger a little, so a swipe feels connected.
        const r = canvas.getBoundingClientRect();
        this.focus.drag = (g.dx / r.width) * this.focusNow.w * 0.6;
        this.wake();
      } else if (g.kind === "pan") {
        this.panBy(e.clientX - g.x, e.clientY - g.y);
        g.x = e.clientX;
        g.y = e.clientY;
      } else if (g.kind === "orbit") {
        const r = canvas.getBoundingClientRect();
        const dx = e.clientX - prev.x;
        const dy = e.clientY - prev.y;
        this.poseTarget.yaw += (dx / r.width) * 3.2;
        this.poseTarget.pitch = clamp(this.poseTarget.pitch + (dy / r.height) * 2.6, -1.45, 1.45);
        this.pose.yaw = this.poseTarget.yaw;
        this.pose.pitch = this.poseTarget.pitch;
        const t = performance.now();
        g.samples.push({ x: e.clientX, y: e.clientY, t });
        while (g.samples.length > 2 && t - g.samples[0].t > 90) g.samples.shift();
        this.wake();
      }
    };

    const onUp = (e: PointerEvent) => {
      if (!pointers.has(e.pointerId)) return;
      pointers.delete(e.pointerId);
      const cancelled = e.type === "pointercancel";
      if (g.kind === "pinch") {
        if (pointers.size === 1) {
          const [p] = [...pointers.values()];
          g = this.viewTarget.z > 1.01 ? { kind: "pan", x: p.x, y: p.y } : { kind: "none" };
        } else g = { kind: "none" };
        return;
      }
      if (pointers.size) return;
      const gg = g;
      g = { kind: "none" };
      if (gg.kind === "pending" && !cancelled) {
        // A tap: turn on in the direction of the side tapped.
        if (performance.now() - gg.t0 > 600) return;
        const r = canvas.getBoundingClientRect();
        if (this.single || gg.hx === null) {
          if (e.clientX - r.left > r.width / 2) this.next();
          else this.prev();
        } else if (gg.hx >= 0) this.next();
        else this.prev();
      } else if (gg.kind === "turn") releaseTurn(gg, cancelled);
      else if (gg.kind === "swipe") {
        this.focus.drag = 0;
        if (!cancelled && Math.abs(gg.dx) > 40) {
          if (gg.dx < 0) this.next();
          else this.prev();
        }
        this.wake();
      } else if (gg.kind === "orbit") {
        // Carry on spinning a little after letting go.
        const s = gg.samples;
        if (s.length >= 2 && !this.reduced.matches) {
          const a = s[0];
          const b = s[s.length - 1];
          const dt = (b.t - a.t) / 1000;
          if (dt > 0.005) {
            const r = canvas.getBoundingClientRect();
            this.poseVel.yaw = clamp((((b.x - a.x) / r.width) * 3.2) / dt, -8, 8);
            this.poseVel.pitch = clamp((((b.y - a.y) / r.height) * 2.6) / dt, -6, 6);
          }
        }
        this.wake();
      }
    };

    const onWheel = (e: WheelEvent) => {
      const zoomed = this.viewTarget.z > 1.01;
      const fs = document.fullscreenElement && this.host.closest(":fullscreen");
      if (e.ctrlKey || this.mode === "3d" || fs) {
        e.preventDefault();
        const { nx, ny } = ndcOf(e.clientX, e.clientY);
        const dy = e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY;
        this.zoomAt(Math.exp(-dy * (e.ctrlKey ? 0.01 : 0.0022)), nx, ny);
      } else if (zoomed) {
        e.preventDefault();
        this.panBy(-e.deltaX, -e.deltaY);
      }
    };

    const onLeave = () => {
      this.tilt = { x: 0, y: 0 };
      this.wake();
    };

    canvas.addEventListener("pointerdown", onDown);
    canvas.addEventListener("pointermove", onMove);
    canvas.addEventListener("pointerup", onUp);
    canvas.addEventListener("pointercancel", onUp);
    canvas.addEventListener("pointerleave", onLeave);
    canvas.addEventListener("wheel", onWheel, { passive: false });
    // Safari's own pinch gesture would zoom the whole page.
    const stopGesture = (e: Event) => e.preventDefault();
    canvas.addEventListener("gesturestart", stopGesture);
    canvas.addEventListener("contextmenu", stopGesture);
    this.cleanups.push(() => {
      canvas.removeEventListener("pointerdown", onDown);
      canvas.removeEventListener("pointermove", onMove);
      canvas.removeEventListener("pointerup", onUp);
      canvas.removeEventListener("pointercancel", onUp);
      canvas.removeEventListener("pointerleave", onLeave);
      canvas.removeEventListener("wheel", onWheel);
      canvas.removeEventListener("gesturestart", stopGesture);
      canvas.removeEventListener("contextmenu", stopGesture);
    });
    this.updateTouchAction();

    const ro = new ResizeObserver(() => this.resize());
    ro.observe(this.host);
    this.cleanups.push(() => ro.disconnect());
    const io = new IntersectionObserver(([en]) => {
      this.visible = en.isIntersecting;
      if (this.visible) this.wake();
    });
    io.observe(this.host);
    this.cleanups.push(() => io.disconnect());
    const onVis = () => !document.hidden && this.wake();
    document.addEventListener("visibilitychange", onVis);
    this.cleanups.push(() => document.removeEventListener("visibilitychange", onVis));

    // If the phone takes the graphics away (low memory), get them back.
    const lost = (e: Event) => e.preventDefault();
    const restored = () => {
      for (const t of [this.atlas, ...this.thumbs, ...[...this.loaded.values()].map((v) => v.tex), this.blank]) if (t) t.needsUpdate = true;
      for (const l of this.leaves) l.sig = "";
      this.wake();
    };
    canvas.addEventListener("webglcontextlost", lost);
    canvas.addEventListener("webglcontextrestored", restored);
    this.cleanups.push(() => {
      canvas.removeEventListener("webglcontextlost", lost);
      canvas.removeEventListener("webglcontextrestored", restored);
    });
  }

  // ---- Drawing ---------------------------------------------------------------------

  private emit() {
    const st: FlipbookState = {
      pages: this.pagesInView(),
      zoom: Math.round(this.viewTarget.z * 100) / 100,
      mode: this.mode,
      single: this.single,
      atStart: this.s <= 0,
      atEnd: this.s >= this.L,
    };
    const sig = JSON.stringify(st);
    if (sig === this.lastStateSig) return;
    this.lastStateSig = sig;
    this.onState(st);
  }

  private wake() {
    if (this.running || this.disposed || !this.visible) return;
    this.running = true;
    requestAnimationFrame(this.frame);
  }

  private frame = () => {
    if (this.disposed) return;
    // The same clock the turns were timed by (a frame's own time can run a little behind).
    const now = performance.now();
    const dt = Math.min(0.05, this.lastFrame ? (now - this.lastFrame) / 1000 : 1 / 60);
    this.lastFrame = now;
    let moving = false;
    const quick = this.reduced.matches;

    // Leaves
    let turningChanged = false;
    for (const l of this.leaves) {
      if (l.tw) {
        const t = (now - l.tw.t0) / l.tw.dur;
        if (t >= 1) {
          l.theta = l.target;
          l.tw = null;
          turningChanged = true;
        } else if (t > 0) l.theta = l.tw.from + (l.target - l.tw.from) * l.tw.ease(t);
        moving = true;
      } else if (l.held) moving = true;
    }
    if (turningChanged) {
      this.schedule();
      this.emit();
    }

    const movers = this.leaves.filter((l) => l.tw || l.held || (l.theta > 1e-4 && l.theta < Math.PI - 1e-4));
    // The top resting leaf on each side, which can catch a shadow.
    let topR = -1;
    let topL = -1;
    for (const l of this.leaves) {
      if (movers.includes(l)) continue;
      if (l.theta < 1e-4 && topR < 0) topR = l.i;
      if (l.theta > Math.PI - 1e-4) topL = l.i;
    }
    const shadeR = topR >= 0 ? this.castShade(true, movers) : null;
    const shadeL = topL >= 0 ? this.castShade(false, movers) : null;
    const three = this.mode === "3d" || Math.abs(this.pose.pitch) > 0.05 || Math.abs(this.pose.yaw) > 0.05;
    // The pose for this frame, which the page shading depends on.
    this.pivot.rotation.set(this.pose.pitch, this.pose.yaw, 0, "YXZ");
    this.pivot.updateMatrix();
    const poseSig = `${this.pose.pitch.toFixed(3)},${this.pose.yaw.toFixed(3)}`;
    // Shade into the spine only when the book is open (never on a closed cover).
    const bookOpen = (this.s > 0 && this.s < this.L) || movers.length > 0;
    for (const l of this.leaves) {
      const isMover = movers.includes(l);
      const shade = l.i === topR ? shadeR : l.i === topL ? shadeL : null;
      // Flat on, only the top two leaves of each pile can be seen.
      const nearTop = (l.theta < 1e-4 && topR >= 0 && l.i - topR < 2) || (l.theta > Math.PI - 1e-4 && topL >= 0 && topL - l.i < 2);
      const show = three || isMover || nearTop;
      l.front.visible = l.back.visible = show;
      if (!show) continue;
      const sig = `${l.theta.toFixed(5)}|${l.dir}|${poseSig}|${bookOpen}|${shade ? Array.from(shade.filter((_, k) => k % 4 === 0), (v) => v.toFixed(3)).join(",") : ""}`;
      if (sig !== l.sig) {
        l.sig = sig;
        this.shapeLeaf(l, shade, bookOpen);
      }
    }
    // The piles of paper under the top leaves, for depth when tilted.
    const restR = this.leaves.filter((l) => !movers.includes(l) && l.theta < 1e-4);
    const restL = this.leaves.filter((l) => !movers.includes(l) && l.theta > Math.PI - 1e-4);
    this.placeStack(this.stackR, restR, true);
    this.placeStack(this.stackL, restL, false);

    // Framing: glide between the cover, spreads and single pages.
    {
      const e = quick ? 1 : 1 - Math.exp(-dt * 7);
      const goalCx = this.focus.cx - this.focus.drag;
      const dcx = goalCx - this.focusNow.cx;
      const dw = this.focus.w - this.focusNow.w;
      if (Math.abs(dcx) + Math.abs(dw) > 1e-4) {
        this.focusNow.cx += this.focus.drag ? dcx * Math.min(1, e * 3) : dcx * e;
        this.focusNow.w += dw * e;
        moving = true;
      } else {
        this.focusNow.cx = goalCx;
        this.focusNow.w = this.focus.w;
      }
      this.book.position.x = -this.focusNow.cx;
      this.fitCamera();
    }

    // Zoom and pan
    {
      const e = quick ? 1 : 1 - Math.exp(-dt * 14);
      const v = this.view;
      const t = this.viewTarget;
      v.z += (t.z - v.z) * e;
      v.x += (t.x - v.x) * e;
      v.y += (t.y - v.y) * e;
      if (Math.abs(t.z - v.z) > 1e-4 || Math.abs(t.x - v.x) + Math.abs(t.y - v.y) > 1e-5) moving = true;
      else Object.assign(v, t);
      this.placeCamera();
    }

    // Pose: in 3D, spin with a little inertia; reading, face on with a slight tilt to the pointer.
    {
      const pv = this.poseVel;
      if (Math.abs(pv.yaw) + Math.abs(pv.pitch) > 0.01) {
        this.poseTarget.yaw += pv.yaw * dt;
        this.poseTarget.pitch = clamp(this.poseTarget.pitch + pv.pitch * dt, -1.45, 1.45);
        const damp = Math.exp(-dt * 4.5);
        pv.yaw *= damp;
        pv.pitch *= damp;
        moving = true;
      } else {
        pv.yaw = 0;
        pv.pitch = 0;
      }
      const goal =
        this.mode === "read"
          ? { pitch: this.reduced.matches ? 0 : -this.tilt.y * 0.035, yaw: this.reduced.matches ? 0 : this.tilt.x * 0.05 }
          : this.poseTarget;
      const e = quick ? 1 : 1 - Math.exp(-dt * 6);
      const dp = goal.pitch - this.pose.pitch;
      const dy = goal.yaw - this.pose.yaw;
      if (Math.abs(dp) + Math.abs(dy) > 1e-4) {
        this.pose.pitch += dp * e;
        this.pose.yaw += dy * e;
        moving = true;
      } else {
        this.pose.pitch = goal.pitch;
        this.pose.yaw = goal.yaw;
      }
      if (this.mode === "read" && Math.abs(this.poseTarget.yaw) > 0) {
        // Coming back from 3D the long way round would spin; take the short way.
        const turns = Math.round(this.pose.yaw / (Math.PI * 2));
        this.pose.yaw -= turns * Math.PI * 2;
        this.poseTarget = { pitch: 0, yaw: 0 };
      }
      this.pivot.rotation.set(this.pose.pitch, this.pose.yaw, 0, "YXZ");
    }

    // The shadow under the book follows its footprint.
    {
      const open = this.leaves.some((l) => l.theta > 0.02) && this.leaves.some((l) => l.theta < Math.PI - 0.02);
      const w = open ? 2 : 1;
      const cx = open ? 0 : this.s >= this.L ? -0.5 : 0.5;
      this.shadow.scale.set(w * 1.18, this.PH * 1.12, 1);
      this.shadow.position.set(cx, -0.015, this.Zs - (this.L + 2) * T);
      this.shadowMat.opacity = this.mode === "3d" ? 0.75 : 0.5;
    }

    // Light follows the pose a little, so turning the book catches the light.
    this.key.position.set(0.25 - this.pose.yaw * 0.2, 0.55, 1);

    if (this.uploadOne()) moving = true;
    if (this.uploads.length) moving = true;

    this.renderer.render(this.scene, this.camera);
    if ((moving || this.uploads.length) && this.visible && !document.hidden) requestAnimationFrame(this.frame);
    else {
      this.running = false;
      this.lastFrame = 0;
    }
  };

  private placeStack(mesh: Mesh, rest: Leaf[], right: boolean) {
    // Under every resting leaf but the top one, inset so the top leaf covers it.
    if (rest.length < 3) {
      mesh.visible = false;
      return;
    }
    const heights = rest.map((l) => this.Zs + (right ? this.restRise(l.i).r : this.restRise(l.i).l));
    const top = Math.max(...heights) - T * 1.2;
    const bottom = Math.min(...heights) + T * 0.4;
    if (top - bottom < T * 0.5) {
      mesh.visible = false;
      return;
    }
    const x0 = 0.3;
    const x1 = 0.996;
    mesh.visible = true;
    mesh.scale.set(x1 - x0, this.PH - 0.008, top - bottom);
    mesh.position.set(((x0 + x1) / 2) * (right ? 1 : -1), 0, (top + bottom) / 2);
  }
}
