export const SITE_URL = (() => {
  const raw = (process.env.NEXT_PUBLIC_SITE_URL ?? "").trim();
  try {
    return new URL(/^https?:\/\//i.test(raw) ? raw : `https://${raw}`).origin;
  } catch {
    return "https://inspirelincoln.uk";
  }
})();
export const SITE_NAME = "INSPIRE National Medical Research Conference";
export const SITE_SHORT = "INSPIRE";
export const CONTACT_EMAIL = process.env.NEXT_PUBLIC_CONTACT_EMAIL ?? null;

export const SOCIAL_LINKS: { label: string; url: string }[] = [
  // Add official accounts here once confirmed, e.g. { label: "Instagram", url: "https://..." }
];

export interface NavItem {
  label: string;
  href: string;
}

/**
 * The whole public site, kept deliberately short. The conference is over, so
 * the people come first: winners and presenters, speakers and the photos.
 * The programme, map and venue pages stay up as an archive (see the footer).
 */
/** The Slides & posters section. Menus link to it only while the site owner has it switched on. */
export const WORK_HREF = "/presenters/work";

export const NAV: NavItem[] = [
  { label: "Winners", href: "/presenters#winners" },
  { label: "Presenters", href: "/presenters" },
  { label: "Slides & posters", href: "/presenters/work" },
  { label: "Speakers", href: "/speakers" },
  { label: "Workshops", href: "/workshops" },
  { label: "Gallery", href: "/gallery" },
  { label: "Sponsors", href: "/sponsors" },
  { label: "About", href: "/about" },
];

export const FOOTER_LINKS = {
  explore: [
    { label: "Presenters & winners", href: "/presenters" },
    { label: "Slides & posters", href: "/presenters/work" },
    { label: "Speakers", href: "/speakers" },
    { label: "Workshops", href: "/workshops" },
    { label: "Gallery", href: "/gallery" },
    { label: "Feedback", href: "/portal/after" },
    { label: "Sponsors", href: "/sponsors" },
  ],
  /** The day itself, kept as a record. */
  archive: [
    { label: "Programme", href: "/programme" },
    { label: "Campus map", href: "/map" },
    { label: "Venue & FAQs", href: "/conference" },
  ],
  participate: [
    { label: "Log in", href: "/login" },
    { label: "Register", href: "/signup" },
    { label: "Venue & FAQs", href: "/conference" },
    { label: "About INSPIRE", href: "/about" },
    { label: "Contact", href: "/contact" },
  ],
  legal: [
    { label: "Privacy notice", href: "/privacy" },
    { label: "Cookies", href: "/cookies" },
    { label: "Accessibility", href: "/accessibility" },
    { label: "Terms", href: "/terms" },
  ],
};
