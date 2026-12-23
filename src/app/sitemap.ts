import type { MetadataRoute } from "next";
import { getPresentations, getSpeakers, getWorkshops } from "@/lib/data/content";
import { SITE_URL } from "@/lib/site";

export const revalidate = 3600;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const [speakers, workshops, work] = await Promise.all([getSpeakers(), getWorkshops(), getPresentations()]);
  const now = new Date();
  const pages = ["", "/programme", "/map", "/speakers", "/presenters", ...(work.length ? ["/presenters/work"] : []), "/gallery", "/conference", "/about", "/workshops", "/sponsors", "/today", "/signup", "/contact", "/privacy", "/cookies", "/accessibility", "/terms"];
  return [
    ...pages.map((p) => ({ url: `${SITE_URL}${p}`, lastModified: now, changeFrequency: "weekly" as const, priority: p === "" ? 1 : 0.7 })),
    ...speakers.map((s) => ({ url: `${SITE_URL}/speakers/${s.slug}`, lastModified: now })),
    ...workshops.map((w) => ({ url: `${SITE_URL}/workshops/${w.slug}`, lastModified: now })),
    ...work.map((w) => ({ url: `${SITE_URL}/presenters/work/${w.key}`, lastModified: now })),
  ];
}
