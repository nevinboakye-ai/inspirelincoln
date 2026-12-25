/**
 * Counts something done with the booklet or a certificate, from the browser.
 * No cookies and nothing stored on the device. Browsers that send Do Not
 * Track or Global Privacy Control aren't counted.
 */
export function trackContent(e: { item: "booklet" | "certificate"; action: string; page?: number; serial?: string }) {
  if (typeof navigator === "undefined") return;
  const nav = navigator as Navigator & { globalPrivacyControl?: boolean };
  if (nav.globalPrivacyControl || nav.doNotTrack === "1") return;
  let referrer = "";
  try {
    const r = document.referrer ? new URL(document.referrer) : null;
    if (r && r.host !== location.host) referrer = r.host;
  } catch {}
  const body = JSON.stringify({ ...e, referrer });
  try {
    if (!navigator.sendBeacon?.("/api/track", new Blob([body], { type: "application/json" })))
      fetch("/api/track", { method: "POST", body, keepalive: true, headers: { "Content-Type": "application/json" } }).catch(() => {});
  } catch {}
}
