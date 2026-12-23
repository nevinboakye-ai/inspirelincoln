"use client";
import type { PDFDocumentProxy } from "pdfjs-dist";

/*
 * The browser side of reading slides and posters on the Presenters page: fresh links to the private
 * files, and PDF.js, loaded only when a PDF is on screen. Links and opened
 * PDFs are kept for the visit, so going from a thumbnail to the viewer (or
 * back) doesn't download anything twice.
 */

type Lib = typeof import("pdfjs-dist");
let lib: Promise<Lib> | null = null;
/** The older-browser build keeps it working on older phones. */
function loadPdfjs() {
  return (lib ??= import("pdfjs-dist/legacy/build/pdf.mjs").then((m) => {
    m.GlobalWorkerOptions.workerPort = new Worker(new URL("pdfjs-dist/legacy/build/pdf.worker.min.mjs", import.meta.url), { type: "module" });
    return m as Lib;
  }));
}

/** Phones refuse canvases much bigger than this, so huge posters are drawn a little softer instead. */
export const MAX_PIXELS = 12_000_000;

const links = new Map<string, { url: string; until: number }>();
const pending = new Map<string, Promise<string>>();

/** A link to the file that lasts an hour, reused until shortly before it runs out. */
export function fileLink(key: string, fresh = false): Promise<string> {
  const hit = links.get(key);
  if (!fresh && hit && hit.until > Date.now()) return Promise.resolve(hit.url);
  const p = pending.get(key);
  if (p && !fresh) return p;
  const next = fetch(`/api/presentations/${encodeURIComponent(key)}`, { cache: "no-store" })
    .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
    .then((j: { url: string; expiresIn?: number }) => {
      links.set(key, { url: j.url, until: Date.now() + Math.max(60, (j.expiresIn ?? 3600) - 300) * 1000 });
      return j.url;
    })
    .finally(() => pending.delete(key));
  pending.set(key, next);
  return next;
}

const docs = new Map<string, Promise<PDFDocumentProxy>>();

/**
 * The PDF for a key, opened once per visit. Only the parts needed are
 * fetched (range requests), so a thumbnail of a 40 MB poster doesn't pull
 * the whole file.
 */
export function openPdf(key: string): Promise<PDFDocumentProxy> {
  let d = docs.get(key);
  if (!d) {
    d = Promise.all([loadPdfjs(), fileLink(key)]).then(
      ([pdfjs, url]) => pdfjs.getDocument({ url, disableAutoFetch: true, disableStream: true, rangeChunkSize: 262_144 }).promise,
    );
    d.catch(() => docs.delete(key));
    docs.set(key, d);
  }
  return d;
}

/**
 * Draws one page into a new canvas `cssWidth` pixels wide on screen, sharp
 * on high-density screens but never bigger than phones allow.
 */
export async function drawPage(doc: PDFDocumentProxy, n: number, cssWidth: number, signal?: { cancelled: boolean }) {
  const page = await doc.getPage(n);
  const base = page.getViewport({ scale: 1 });
  let scale = (cssWidth / base.width) * Math.min(window.devicePixelRatio || 1, 2);
  const px = base.width * base.height * scale * scale;
  if (px > MAX_PIXELS) scale *= Math.sqrt(MAX_PIXELS / px);
  const viewport = page.getViewport({ scale });
  const canvas = document.createElement("canvas");
  canvas.width = Math.floor(viewport.width);
  canvas.height = Math.floor(viewport.height);
  canvas.setAttribute("aria-hidden", "true");
  const task = page.render({ canvas, viewport });
  if (signal) {
    const poll = setInterval(() => signal.cancelled && task.cancel(), 50);
    try {
      await task.promise;
    } finally {
      clearInterval(poll);
    }
  } else await task.promise;
  return canvas;
}

/** Each page's size at scale 1, for laying pages out before they're drawn. */
export async function pageSizes(doc: PDFDocumentProxy, max = 150) {
  const out: { w: number; h: number }[] = [];
  for (let i = 1; i <= Math.min(doc.numPages, max); i++) {
    const v = (await doc.getPage(i)).getViewport({ scale: 1 });
    out.push({ w: v.width, h: v.height });
  }
  return out;
}

/** At most a few thumbnails are drawn at once, so a long page stays smooth. */
let running = 0;
const queue: (() => void)[] = [];
export async function inTurn<T>(job: () => Promise<T>): Promise<T> {
  if (running >= 2) await new Promise<void>((r) => queue.push(r));
  running++;
  try {
    return await job();
  } finally {
    running--;
    queue.shift()?.();
  }
}
