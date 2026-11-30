// Helpers shared by the page builders (build-site.mjs, dead-pages.mjs, sitemap.mjs).
// No I/O except reading the committed data files.
import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

export const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

// Escapes text and puts identifiers that contain underscores into code elements.
export const rich = (s) => esc(s).replace(/[A-Za-z][A-Za-z0-9]*(?:_[A-Za-z0-9]+)+/g, (m) => `<code>${m}</code>`);

// The result of scripts/check-links.mjs --write, or null if it was never run.
export function loadLinkCheck() {
  const p = join(root, 'data', 'link-check.json');
  return existsSync(p) ? JSON.parse(readFileSync(p, 'utf8')) : null;
}

// data/site.json: the one place the site origin lives.
export function loadSite() {
  return JSON.parse(readFileSync(join(root, 'data', 'site.json'), 'utf8'));
}

// data/compat-routes.json: which compat routes exist, and which were dropped and why.
export function loadCompatRoutes() {
  return JSON.parse(readFileSync(join(root, 'data', 'compat-routes.json'), 'utf8'));
}

const LINK_FLAG = {
  dead: (r) => `the page no longer answers (HTTP ${r.http})`,
  unreachable: () => 'the page did not answer',
  redirected: () => 'the address now shows a different page',
  blocked: () => 'the site refuses automated checks, so the link was not confirmed',
};

// Entries whose link did not come back clean, by id. A flag never changes the claim above it.
export function linkFlagMap(linkCheck) {
  return new Map(((linkCheck && linkCheck.results) || []).filter((r) => LINK_FLAG[r.status]).map((r) => [r.id, r]));
}

// The flag line, with the check date and the date the notice was read.
export function linkFlagParagraph(api, flag, linkCheck, className) {
  return `<p class="${className}">Link check ${esc(linkCheck.checked_on)}: ${esc(LINK_FLAG[flag.status](flag))}. The notice was read on ${esc(api.source.read_on)}; what is stated above rests on that reading.</p>`;
}
