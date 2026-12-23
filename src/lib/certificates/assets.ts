import "server-only";
import fs from "node:fs";
import path from "node:path";
import { create, type Font } from "fontkit";

/**
 * The fonts, logos, signatures and paper texture printed on certificates.
 * They live beside this file (src/lib/certificates/assets) and are read
 * once per server. next.config.ts includes them in the routes that draw
 * certificates.
 */
const DIR = path.join(process.cwd(), "src/lib/certificates/assets");

/** Each face has its own family name, so the PDF knows exactly which file to use. */
export const FACES = {
  "Fraunces": "Fraunces-Regular.ttf",
  "Fraunces Italic": "Fraunces-Italic.ttf",
  "Fraunces SemiBold Italic": "Fraunces-SemiBoldItalic.ttf",
  "Fraunces Bold": "Fraunces-Bold.ttf",
  "Inter": "Inter-Regular.ttf",
  "Inter Italic": "Inter-Italic.ttf",
  "Inter Medium": "Inter-Medium.ttf",
  "Inter SemiBold": "Inter-SemiBold.ttf",
  "Inter Bold": "Inter-Bold.ttf",
} as const;
export type Face = keyof typeof FACES;

export interface Img {
  href: string;
  w: number;
  h: number;
}

export interface Assets {
  fontFiles: Record<Face, Buffer>;
  fonts: Record<Face, Font>;
  silk: Img;
  partners: { nottingham: Img; leicester: Img; uea: Img };
  lincoln: Img;
  /** Inner markup and view box of the conference logo. */
  logo: { body: string; vb: [number, number, number, number] };
  signatures: Record<"danny" | "nadhisha" | "nevin", { d: string; w: number; h: number }>;
}

function pngSize(b: Buffer) {
  return { w: b.readUInt32BE(16), h: b.readUInt32BE(20) };
}

function jpegSize(b: Buffer) {
  let i = 2;
  while (i < b.length) {
    if (b[i] !== 0xff) {
      i++;
      continue;
    }
    const marker = b[i + 1];
    const len = b.readUInt16BE(i + 2);
    if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) return { h: b.readUInt16BE(i + 5), w: b.readUInt16BE(i + 7) };
    i += 2 + len;
  }
  throw new Error("Not a JPEG");
}

function image(name: string): Img {
  const b = fs.readFileSync(path.join(DIR, "images", name));
  const jpeg = name.endsWith(".jpg");
  const { w, h } = jpeg ? jpegSize(b) : pngSize(b);
  return { href: `data:image/${jpeg ? "jpeg" : "png"};base64,${b.toString("base64")}`, w, h };
}

function signature(name: string) {
  const svg = fs.readFileSync(path.join(DIR, "images", name), "utf8");
  const vb = /viewBox="0 0 ([\d.]+) ([\d.]+)"/.exec(svg);
  const d = /\sd="([^"]+)"/.exec(svg);
  if (!vb || !d) throw new Error(`Bad signature file ${name}`);
  return { d: d[1], w: Number(vb[1]), h: Number(vb[2]) };
}

function logo() {
  const svg = fs.readFileSync(path.join(DIR, "images", "logo.svg"), "utf8");
  const vb = /viewBox="([-\d.\s]+)"/.exec(svg)![1].trim().split(/\s+/).map(Number) as [number, number, number, number];
  const body = svg
    .replace(/^[\s\S]*?<svg[^>]*>/, "")
    .replace(/<\/svg>\s*$/, "")
    .replace(/<title>[\s\S]*?<\/title>/g, "")
    .replace(/<metadata>[\s\S]*?<\/metadata>/g, "")
    .trim();
  return { body, vb };
}

let cached: Assets | null = null;

export function certificateAssets(): Assets {
  if (cached) return cached;
  const fontFiles = Object.fromEntries(Object.entries(FACES).map(([k, file]) => [k, fs.readFileSync(path.join(DIR, "fonts", file))])) as Record<Face, Buffer>;
  const fonts = Object.fromEntries(Object.entries(fontFiles).map(([k, b]) => [k, create(b) as Font])) as Record<Face, Font>;
  cached = {
    fontFiles,
    fonts,
    silk: image("silk.jpg"),
    partners: { nottingham: image("nottingham.png"), leicester: image("leicester.png"), uea: image("uea.png") },
    lincoln: image("lincoln.png"),
    logo: logo(),
    signatures: { danny: signature("sig-danny.svg"), nadhisha: signature("sig-nadhisha.svg"), nevin: signature("sig-nevin.svg") },
  };
  return cached;
}
