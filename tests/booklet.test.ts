import { existsSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { LEAF, leafCurve, type BookletManifest } from "@/components/release/flipbook-engine";
import manifest from "@/lib/release/booklet.json";

const m = manifest as BookletManifest;
const pub = path.resolve(__dirname, "../public");
const file = (p: string) => path.join(pub, p);

describe("post-conference booklet files", () => {
  it("has every page at both sizes, the contact sheet, the text and the PDF", () => {
    expect(m.pages).toBeGreaterThan(1);
    for (let p = 1; p <= m.pages; p++) {
      const n = String(p).padStart(2, "0");
      expect(existsSync(file(`${m.base}/m/${n}.webp`)), `m/${n}`).toBe(true);
      expect(existsSync(file(`${m.base}/h/${n}.webp`)), `h/${n}`).toBe(true);
    }
    expect(existsSync(file(`${m.base}/thumbs.webp`))).toBe(true);
    const text = JSON.parse(readFileSync(file(`${m.base}/text.json`), "utf8")) as string[];
    expect(text).toHaveLength(m.pages);
    expect(statSync(file(`${m.base}/${m.pdf.name}`)).size).toBe(m.pdf.bytes);
  });

  it("keeps each page light enough for phones", () => {
    for (let p = 1; p <= m.pages; p++) {
      const n = String(p).padStart(2, "0");
      expect(statSync(file(`${m.base}/m/${n}.webp`)).size).toBeLessThan(400_000);
    }
    expect(statSync(file(`${m.base}/thumbs.webp`)).size).toBeLessThan(300_000);
  });

  it("lists contents pages that are in the booklet, in order", () => {
    expect(m.contents.length).toBeGreaterThan(3);
    let last = 0;
    for (const c of m.contents) {
      expect(c.page).toBeGreaterThan(last);
      expect(c.page).toBeLessThanOrEqual(m.pages);
      last = c.page;
    }
  });
});

describe("turning a leaf", () => {
  const L = Math.ceil(m.pages / 2);
  const Zs = ((L + 1) / 2) * LEAF.T;
  const rise = (i: number) => ({ r: (L - i) * LEAF.T - Zs, l: (i + 1) * LEAF.T - Zs });
  const shape = (i: number, theta: number, dir = -1) => {
    const r = rise(i);
    return leafCurve(theta, dir, r.r, r.l, Zs);
  };

  it("never stretches the paper", () => {
    for (const theta of [0, 0.4, 1.2, Math.PI / 2, 2.5, Math.PI]) {
      for (const dir of [-1, 1]) {
        const c = shape(5, theta, dir);
        let len = 0;
        for (let j = 1; j <= LEAF.SEG; j++) len += Math.hypot(c.x[j] - c.x[j - 1], c.z[j] - c.z[j - 1]);
        expect(len).toBeCloseTo(1, 3);
      }
    }
  });

  it("lies flat on the right at rest, and on the left once turned", () => {
    const a = shape(3, 0);
    expect(a.x[LEAF.SEG]).toBeGreaterThan(0.99);
    const b = shape(3, Math.PI);
    expect(b.x[LEAF.SEG]).toBeLessThan(-0.99);
  });

  it("stacks the resting leaves one on another without crossing", () => {
    for (let i = 0; i < L - 1; i++) {
      // On the right the lower-numbered leaf is on top; on the left, the higher.
      const top = shape(i, 0);
      const under = shape(i + 1, 0);
      const ltop = shape(i + 1, Math.PI);
      const lunder = shape(i, Math.PI);
      for (let j = 1; j <= LEAF.SEG; j++) {
        expect(top.z[j]).toBeGreaterThan(under.z[j]);
        expect(ltop.z[j]).toBeGreaterThan(lunder.z[j]);
      }
    }
  });

  it("keeps two leaves turning together apart, the one ahead in front", () => {
    for (const [ahead, behind] of [
      [1.0, 0.6],
      [2.0, 1.1],
      [3.0, 2.2],
    ]) {
      const a = shape(4, ahead);
      const b = shape(5, behind);
      for (let j = 1; j <= LEAF.SEG; j++) expect(a.phi[j]).toBeGreaterThan(b.phi[j]);
    }
  });
});
