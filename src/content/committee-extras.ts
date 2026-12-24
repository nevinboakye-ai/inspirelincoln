/**
 * Fill-ins for supporting committee members whose account is missing a
 * photo or their full name, keyed by the name on their account (lower
 * case). Anything set in Admin > Committee or on their account wins.
 */
export const COMMITTEE_EXTRAS: Record<string, { name?: string; photoUrl?: string }> = {
  "kierat cheema": { photoUrl: "/committee/kierat-cheema.webp" },
  akul: { name: "Akul Nair", photoUrl: "/committee/akul-nair.webp" },
  "akul nair": { photoUrl: "/committee/akul-nair.webp" },
};
