#!/usr/bin/env python3
"""
Builds the web copy of the post-conference booklet for the Release page.

    python3 scripts/booklet/build.py path/to/INSPIRE-2026-Post-Conference-Booklet.pdf

Needs poppler (pdftoppm, pdftotext) and `pip install pillow numpy pymupdf`.

Writes, into public/booklet/<version>/ (the version is a hash of the PDF, so
the files can be cached for ever and a new booklet never shows stale pages):
  m/NN.webp   every page 1024 px wide, what the reader normally shows
  h/NN.webp   every page 2048 px wide, loaded only when someone zooms in
  thumbs.webp all the pages small, in one image: shown instantly while the
              sharper pages load, and in the page strip
  text.json   the words on each page, for the text view and screen readers
  <name>.pdf  a lighter copy of the PDF to download (photos at 150 dpi)
and src/lib/release/booklet.json, which tells the page what's there.
Older versions in public/booklet/ are removed.
"""
import hashlib, json, os, re, shutil, subprocess, sys, tempfile
from pathlib import Path

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
OUT_BASE = ROOT / "public" / "booklet"
MANIFEST = ROOT / "src" / "lib" / "release" / "booklet.json"
PDF_NAME = "INSPIRE-2026-Post-Conference-Booklet.pdf"

M_W, H_W = 1024, 2048
THUMB_W, THUMB_COLS = 160, 8


def run(*args):
    subprocess.run(args, check=True, capture_output=True)


def lighter_pdf(src: Path, out: Path, tmp: Path):
    """Downsamples the photos. Pages whose look changes at all (MuPDF can drop
    image patterns) are kept exactly as they were."""
    import pymupdf

    small = tmp / "small.pdf"
    doc = pymupdf.open(src)
    doc.rewrite_images(dpi_threshold=170, dpi_target=150, quality=78)
    doc.save(small, garbage=3, deflate=True)
    doc.close()
    a, b = tmp / "a", tmp / "b"
    a.mkdir(); b.mkdir()
    run("pdftoppm", "-r", "40", "-gray", str(src), str(a / "p"))
    run("pdftoppm", "-r", "40", "-gray", str(small), str(b / "p"))
    orig, lite = pymupdf.open(src), pymupdf.open(small)
    keep = []
    for i in range(orig.page_count):
        fa, fb = sorted(a.iterdir())[i], sorted(b.iterdir())[i]
        da = np.asarray(Image.open(fa), dtype=np.int16)
        db = np.asarray(Image.open(fb), dtype=np.int16)
        d = np.abs(da - db) if da.shape == db.shape else np.full(1, 255)
        if d.mean() > 2 or (d > 60).mean() > 0.01:
            keep.append(i + 1)
    final = pymupdf.open()
    for i in range(orig.page_count):
        final.insert_pdf(orig if (i + 1) in keep else lite, from_page=i, to_page=i)
    final.set_metadata(orig.metadata)
    final.save(out, garbage=4, deflate=True)
    return keep


def contents(text_page2: str):
    """The contents page: 'Welcome ..... 4' lines."""
    out = []
    for line in text_page2.splitlines():
        m = re.match(r"^\s*(\S.*?\S)\s{2,}(\d{1,3})\s*$", line)
        if m:
            out.append({"title": m.group(1), "page": int(m.group(2))})
    return out


def main():
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    src = Path(sys.argv[1]).resolve()
    data = src.read_bytes()
    version = hashlib.sha256(data).hexdigest()[:10]
    out = OUT_BASE / version
    with tempfile.TemporaryDirectory() as t:
        tmp = Path(t)
        print("Rendering pages…")
        run("pdftoppm", "-scale-to-x", str(H_W), "-scale-to-y", "-1", "-png", str(src), str(tmp / "p"))
        pngs = sorted(tmp.glob("p-*.png"))
        n = len(pngs)
        if out.exists():
            shutil.rmtree(out)
        (out / "m").mkdir(parents=True)
        (out / "h").mkdir()
        first = Image.open(pngs[0])
        aspect = first.height / first.width
        th_h = round(THUMB_W * aspect)
        rows = -(-n // THUMB_COLS)
        atlas = Image.new("RGB", (THUMB_W * THUMB_COLS, th_h * rows), "#0c182c")
        for i, p in enumerate(pngs):
            im = Image.open(p).convert("RGB")
            name = f"{i + 1:02d}.webp"
            im.save(out / "h" / name, "WEBP", quality=80, method=5)
            im.resize((M_W, round(M_W * aspect)), Image.LANCZOS).save(out / "m" / name, "WEBP", quality=80, method=5)
            atlas.paste(im.resize((THUMB_W, th_h), Image.LANCZOS), ((i % THUMB_COLS) * THUMB_W, (i // THUMB_COLS) * th_h))
        atlas.save(out / "thumbs.webp", "WEBP", quality=72, method=6)

        print("Reading the text…")
        texts = []
        for i in range(n):
            r = subprocess.run(["pdftotext", "-f", str(i + 1), "-l", str(i + 1), "-enc", "UTF-8", str(src), "-"], check=True, capture_output=True, text=True)
            # Drop the running footer and tidy the spacing.
            lines = [l.strip() for l in r.stdout.splitlines()]
            lines = [l for l in lines if l and not re.search(r"P\s*O\s*S\s*T\s*-\s*C\s*O\s*N\s*F\s*E\s*R\s*E\s*N\s*C\s*E\s+R\s*E\s*C\s*O\s*R\s*D|REF\.\s*IL26", l)]
            texts.append("\n".join(lines))
        (out / "text.json").write_text(json.dumps(texts, ensure_ascii=False, separators=(",", ":")))
        # The contents page is near the front (page 2, or 3 when it is a two-page spread):
        # use whichever early page has the most "Title ..... N" lines.
        toc_src = max((subprocess.run(["pdftotext", "-f", str(k), "-l", str(k), "-layout", "-enc", "UTF-8", str(src), "-"],
                                      check=True, capture_output=True, text=True).stdout for k in range(2, min(n, 4) + 1)),
                      key=lambda t: len(contents(t)))

        print("Making the lighter PDF…")
        kept = lighter_pdf(src, out / PDF_NAME, tmp)

    for old in OUT_BASE.iterdir():
        if old.is_dir() and old.name != version:
            shutil.rmtree(old)
    manifest = {
        "version": version,
        "base": f"/booklet/{version}",
        "pages": n,
        "aspect": round(aspect, 5),
        "thumb": {"w": THUMB_W, "h": th_h, "cols": THUMB_COLS},
        "sizes": {"m": M_W, "h": H_W},
        "pdf": {"name": PDF_NAME, "bytes": (out / PDF_NAME).stat().st_size},
        "contents": contents(toc_src),
    }
    MANIFEST.parent.mkdir(parents=True, exist_ok=True)
    MANIFEST.write_text(json.dumps(manifest, indent=2) + "\n")
    total = sum(f.stat().st_size for f in out.rglob("*") if f.is_file())
    print(f"Done: {n} pages, version {version}, {total / 1e6:.1f} MB in {out.relative_to(ROOT)}")
    if kept:
        print(f"  pages kept at full quality in the PDF: {kept}")


if __name__ == "__main__":
    main()
