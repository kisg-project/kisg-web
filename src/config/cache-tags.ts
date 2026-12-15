export const CACHE_TAGS = {
  projects: "projects",
  siteplan: "siteplan",
  banners: "banners",
  posts: "posts",
  promos: "promos",
  careers: "careers",
  faqs: "faqs",
  settings: "site-settings",
} as const;

export function projectTag(slug: string): string {
  return `project:${slug}`;
}
