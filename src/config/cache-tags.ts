export const CACHE_TAGS = {
  projects: "projects",
  siteplan: "siteplan",
  banners: "banners",
  posts: "posts",
  promos: "promos",
  careers: "careers",
  faqs: "faqs",
  settings: "site-settings",
  landingPages: "landing-pages",
} as const;

export function landingPageTag(slug: string): string {
  return `lp:${slug}`;
}

export function projectTag(slug: string): string {
  return `project:${slug}`;
}
