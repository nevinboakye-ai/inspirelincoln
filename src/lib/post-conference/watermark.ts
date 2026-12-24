import { watermarkBox } from "@/lib/post-conference/photos";

/** The white Inspire Lincoln 2026 logo (as in the site header), drawn on every downloaded photo. */
const LOGO = "/brand/conference-lockup-white.png";

let logo: Promise<ImageBitmap> | null = null;
function loadLogo() {
  logo ??= fetch(LOGO)
    .then((r) => (r.ok ? r.blob() : Promise.reject(new Error("logo"))))
    .then((b) => createImageBitmap(b))
    .catch((e) => {
      logo = null;
      throw e;
    });
  return logo;
}

/**
 * A copy of the photo with the INSPIRE Lincoln logo in the bottom-right
 * corner, as a JPEG. Done in the browser: the photo is fetched, drawn on a
 * canvas the right way up, and the logo is laid over it with a soft shadow
 * so it shows on light and dark photos alike.
 */
export async function watermarkedPhoto(url: string): Promise<Blob> {
  const [photo, mark] = await Promise.all([
    fetch(url, { mode: "cors", credentials: "omit" })
      .then((r) => (r.ok ? r.blob() : Promise.reject(new Error("photo"))))
      .then((b) => createImageBitmap(b, { imageOrientation: "from-image" })),
    loadLogo(),
  ]);
  const canvas = document.createElement("canvas");
  canvas.width = photo.width;
  canvas.height = photo.height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("canvas");
  ctx.drawImage(photo, 0, 0);
  photo.close();

  const box = watermarkBox(canvas.width, canvas.height, mark.width, mark.height);
  ctx.save();
  ctx.globalAlpha = 0.9;
  ctx.shadowColor = "rgba(8, 16, 32, 0.55)";
  ctx.shadowBlur = Math.max(4, box.height * 0.12);
  ctx.shadowOffsetY = Math.max(1, box.height * 0.02);
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(mark, box.x, box.y, box.width, box.height);
  ctx.restore();

  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("encode"))), "image/jpeg", 0.92));
}

/** Saves a file to the person's device under the given name. */
export function saveFile(blob: Blob, name: string) {
  const href = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = href;
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(href), 60_000);
}
