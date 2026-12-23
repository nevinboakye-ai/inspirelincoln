import {
  BoxGeometry,
  CanvasTexture,
  Color,
  ExtrudeGeometry,
  Group,
  Mesh,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
  Path,
  RepeatWrapping,
  SRGBColorSpace,
  Shape,
  type Material,
  type BufferGeometry,
  type Texture,
} from "three";

/**
 * A picture frame for the certificate, in metres, as you'd hang one: a black
 * satin moulding with a gold inner lip, an ivory mount with a bevelled
 * window that floats the certificate with a margin all round, and glass in
 * front. On the back, a kraft backing board with a hanger, and the
 * certificate's verification details as a label.
 *
 * The certificate itself sits at z = 0, facing +z.
 */
export interface FrameSize {
  /** The certificate. */
  w: number;
  h: number;
}

/** Margin between the certificate and the mount's window. */
const REVEAL = 0.006;
/** Width of the mount round the window. */
const MOUNT = 0.034;
/** Width of the moulding. */
const MOULD = 0.028;
/** How far the moulding comes forward of the certificate, and goes back. */
const FRONT = 0.013;
const BACK = 0.014;

/** The frame's outside size, for fitting it in view. */
export function frameOuter({ w, h }: FrameSize) {
  return { w: w + 2 * (REVEAL + MOUNT + MOULD), h: h + 2 * (REVEAL + MOUNT + MOULD) };
}

const rect = (w: number, h: number) => {
  const s = new Shape();
  s.moveTo(-w / 2, -h / 2);
  s.lineTo(w / 2, -h / 2);
  s.lineTo(w / 2, h / 2);
  s.lineTo(-w / 2, h / 2);
  s.closePath();
  return s;
};
const ring = (ow: number, oh: number, iw: number, ih: number) => {
  const s = rect(ow, oh);
  const hole = new Path();
  hole.moveTo(-iw / 2, -ih / 2);
  hole.lineTo(-iw / 2, ih / 2);
  hole.lineTo(iw / 2, ih / 2);
  hole.lineTo(iw / 2, -ih / 2);
  hole.closePath();
  s.holes.push(hole);
  return s;
};

/** A fine fibrous texture, for the mount board and the kraft backing. */
function fibre(base: string, flecks: string, size = 256) {
  const c = document.createElement("canvas");
  c.width = c.height = size;
  const g = c.getContext("2d")!;
  g.fillStyle = base;
  g.fillRect(0, 0, size, size);
  let seed = 11;
  const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  g.strokeStyle = flecks;
  g.lineWidth = 0.6;
  for (let i = 0; i < size * 6; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const a = rand() * Math.PI;
    const l = 1 + rand() * 4;
    g.globalAlpha = 0.05 + rand() * 0.12;
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l);
    g.stroke();
  }
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  t.wrapS = t.wrapT = RepeatWrapping;
  return t;
}

export function buildFrame(size: FrameSize) {
  const { w, h } = size;
  const win = { w: w + 2 * REVEAL, h: h + 2 * REVEAL };
  const inner = { w: win.w + 2 * MOUNT, h: win.h + 2 * MOUNT };
  const outer = frameOuter(size);
  const group = new Group();
  const geos: BufferGeometry[] = [];
  const mats: Material[] = [];
  const texs: Texture[] = [];
  const add = <G extends BufferGeometry>(g: G, m: Material | Material[], z = 0, name?: string) => {
    geos.push(g);
    const mesh = new Mesh(g, m);
    mesh.position.z = z;
    if (name) mesh.name = name;
    group.add(mesh);
    return mesh;
  };

  // ---- Materials --------------------------------------------------------------
  const lacquer = new MeshPhysicalMaterial({ color: new Color(0x17120f), roughness: 0.42, metalness: 0, clearcoat: 0.8, clearcoatRoughness: 0.22 });
  const gold = new MeshStandardMaterial({ color: new Color(0xc8a04a), roughness: 0.28, metalness: 1 });
  const boardTex = fibre("#f6f1e6", "#b8a98a");
  boardTex.repeat.set(3, 3);
  const board = new MeshStandardMaterial({ color: 0xffffff, map: boardTex, roughness: 0.93, metalness: 0 });
  const core = new MeshStandardMaterial({ color: new Color(0xfffcf3), roughness: 0.9, metalness: 0 });
  const kraftTex = fibre("#a07a52", "#5a3d22");
  kraftTex.repeat.set(4, 4);
  const kraft = new MeshStandardMaterial({ color: 0xffffff, map: kraftTex, roughness: 0.95, metalness: 0 });
  const steel = new MeshStandardMaterial({ color: new Color(0x6d7178), roughness: 0.45, metalness: 1 });
  // Glass: almost invisible, but it catches the light and the room.
  const glass = new MeshPhysicalMaterial({
    color: 0xffffff,
    roughness: 0.03,
    metalness: 0,
    transparent: true,
    opacity: 0.1,
    specularIntensity: 1,
    envMapIntensity: 1.4,
    depthWrite: false,
  });
  mats.push(lacquer, gold, board, core, kraft, steel, glass);
  texs.push(boardTex, kraftTex);

  // ---- Behind the certificate: mount board showing in the margin ----------------
  add(new PlaneGeometry(inner.w, inner.h), board, -0.0012);

  // ---- The mount, with a bevelled window (the white core shows on the bevel) -----
  {
    const bevel = 0.0016;
    const g = new ExtrudeGeometry(ring(inner.w, inner.h, win.w, win.h), {
      depth: 0.0006,
      bevelEnabled: true,
      bevelThickness: bevel,
      bevelSize: bevel,
      bevelOffset: -bevel,
      bevelSegments: 1,
    });
    // Mount board UVs are in metres; scale the fibre to suit.
    const uv = g.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 4, uv.getY(i) * 4);
    add(g, [board, core], 0.0018);
  }

  // ---- The moulding: rounded on both edges, with a gold lip inside -------------------
  {
    const bt = 0.005;
    const bs = 0.006;
    const lip = 0.002; // how far the moulding overlaps the mount
    const g = new ExtrudeGeometry(ring(outer.w, outer.h, inner.w - 2 * lip, inner.h - 2 * lip), {
      depth: FRONT + BACK - 2 * bt,
      bevelEnabled: true,
      bevelThickness: bt,
      bevelSize: bs,
      bevelOffset: -bs,
      bevelSegments: 6,
    });
    add(g, lacquer, -BACK + bt);

    const fillet = 0.004;
    const f = new ExtrudeGeometry(ring(inner.w - 2 * lip + 0.004, inner.h - 2 * lip + 0.004, inner.w - 2 * lip - 2 * fillet, inner.h - 2 * lip - 2 * fillet), {
      depth: 0.0012,
      bevelEnabled: true,
      bevelThickness: 0.0012,
      bevelSize: 0.0012,
      bevelOffset: -0.0012,
      bevelSegments: 3,
    });
    add(f, gold, 0.0042);
  }

  // ---- Glass ----------------------------------------------------------------------
  const pane = add(new PlaneGeometry(inner.w, inner.h), glass, 0.0072, "glass");
  pane.renderOrder = 2;

  // ---- The back: kraft backing, a hanger and the verification label ---------------------
  {
    const back = add(new PlaneGeometry(outer.w - 0.02, outer.h - 0.02), kraft, -BACK - 0.0002);
    back.rotation.y = Math.PI;
    const uv = back.geometry.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 1.6, uv.getY(i) * 1.3);
    // A sawtooth hanger at the top.
    const hanger = add(new BoxGeometry(0.045, 0.009, 0.0012), steel, -BACK - 0.0009);
    hanger.position.y = outer.h / 2 - 0.03;
    for (const x of [-0.019, 0.019]) {
      const pin = add(new BoxGeometry(0.004, 0.004, 0.0016), steel, -BACK - 0.0012);
      pin.position.set(x, outer.h / 2 - 0.03, -BACK - 0.0012);
    }
  }

  let labelled = false;
  return {
    group,
    outer,
    /** Sticks the certificate's verification details on the back. */
    setLabel(label: Texture) {
      if (labelled) return;
      labelled = true;
      const lm = new MeshStandardMaterial({ map: label, roughness: 0.6, metalness: 0 });
      mats.push(lm);
      const l = add(new PlaneGeometry(w * 0.8, h * 0.8), lm, -BACK - 0.0006);
      l.rotation.y = Math.PI;
      l.position.y = -0.008;
    },
    dispose() {
      for (const g of geos) g.dispose();
      for (const m of mats) m.dispose();
      for (const t of texs) t.dispose();
    },
  };
}
