// The sitemap and robots.txt, built from the registry and the origin in data/site.json.
// No lastmod: the repository holds no date for when a page last changed.
import { esc } from './page-parts.mjs';

// The forms Cloudflare Pages serves without a redirect: /examples, not /examples.html.
export function pageUrls(origin, registry) {
  return [`${origin}/`, `${origin}/examples`, `${origin}/graveyard`, ...registry.apis.map((a) => `${origin}/dead/${a.id}/`)];
}

export function sitemapXml(origin, registry) {
  const urls = pageUrls(origin, registry).map((u) => `<url><loc>${esc(u)}</loc></url>`);
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join('\n')}\n</urlset>\n`;
}

export function robotsTxt(origin) {
  return `User-agent: *\nAllow: /\nSitemap: ${origin}/sitemap.xml\n`;
}
