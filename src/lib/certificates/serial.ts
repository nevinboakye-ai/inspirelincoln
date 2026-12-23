/**
 * Certificate numbers, like IL26-ATT-K7MQ-2XRPH. The database makes them
 * (public.new_certificate_serial); this checks one someone typed, so a
 * mistake is caught before we look it up. The last character is a check
 * character over the kind code and the eight random characters, worked out
 * the same way as public.certificate_check_char.
 */
export const SERIAL_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const KIND_CODES = ["ATT", "PRE", "AWD", "JDG", "SPK", "WSL", "COM"];

export function checkChar(body: string): string {
  let s = 0;
  for (const ch of body) s = (s * 31 + SERIAL_ALPHABET.indexOf(ch) + 7) % 32;
  return SERIAL_ALPHABET[s];
}

/**
 * Tidies what someone typed: capitals, no spaces, dashes put back where
 * they belong.
 */
export function normaliseSerial(input: string): string {
  const raw = input
    .toUpperCase()
    .replace(/[\s_.–—]+/g, "")
    .replace(/-/g, "");
  if (!/^IL\d{2}[A-Z]{3}[A-Z0-9]{9}$/.test(raw)) return input.trim().toUpperCase();
  const rest = raw.slice(7);
  return `${raw.slice(0, 4)}-${raw.slice(4, 7)}-${rest.slice(0, 4)}-${rest.slice(4)}`;
}

export type SerialCheck = { ok: true; serial: string } | { ok: false; reason: "format" | "check" };

export function checkSerial(input: string): SerialCheck {
  const serial = normaliseSerial(input);
  const m = /^IL(\d{2})-([A-Z]{3})-([A-HJ-NP-Z2-9]{4})-([A-HJ-NP-Z2-9]{4})([A-HJ-NP-Z2-9])$/.exec(serial);
  if (!m || !KIND_CODES.includes(m[2])) return { ok: false, reason: "format" };
  if (checkChar(m[2] + m[3] + m[4]) !== m[5]) return { ok: false, reason: "check" };
  return { ok: true, serial };
}
