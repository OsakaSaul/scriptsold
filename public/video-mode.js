// Video mode: open any page with ?video=1 and every third-party service, company or person name on
// screen is replaced by a neutral label, so a recording shows none. Display only: the engine and the
// detection read the real text, and nothing here changes what is sent or computed.
// The names come from public/video-terms.js, generated from data/video-mode.json and the registry.
import { ADDRESS, DOMAINS, ENTRIES, TERMS } from './video-terms.js';

const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// Any URL or bare host on a registry domain, with its path: https://[old service address].
const URL_RE = new RegExp(
  `(?<![A-Za-z0-9.@-])(https?:\\/\\/)?(?:[A-Za-z0-9-]+\\.)*(?:${DOMAINS.map(esc).join('|')})(?![A-Za-z0-9-])(?::\\d+)?(?:[/?#][^\\s"'\`<>()\\[\\]{}]*)?`,
  'gi',
);

const IDENT = /[A-Za-z0-9_/\\]/;
const ALNUM = /[A-Za-z0-9]/;

// True when the match sits inside an identifier, a path or a host name, not in a sentence.
function inIdentifier(s, i, j) {
  const prev = s[i - 1] || '';
  const next = s[j] || '';
  return IDENT.test(prev) || IDENT.test(next)
    || (next === '.' && ALNUM.test(s[j + 1] || ''))
    || (prev === '.' && ALNUM.test(s[i - 2] || ''));
}

// A label in a sentence: drop its article after "the" or "a", capitalise it at a sentence start.
function prose(label, before) {
  let out = label;
  if (/\b(the|a|an)\s+$/i.test(before)) out = out.replace(/^(the|a|an)\s+/i, '');
  if (/(^\s*|[.!?]\s+|\n\s*|")$/.test(before)) out = out[0].toUpperCase() + out.slice(1);
  return out;
}

const token = (t, matched) => (/[A-Z]/.test(matched[0]) ? t[0].toUpperCase() + t.slice(1) : t);

const ENTRY_RES = ENTRIES.map((e) => ({ re: new RegExp(esc(e.name), 'g'), label: e.label }));
const TERM_RES = TERMS.map((t) => {
  const left = t.word ? '(?<![A-Za-z0-9])' : '';
  const right = t.word ? `(?![A-Za-z0-9${t.notFollowedBy ? esc(t.notFollowedBy) : ''}])` : '';
  return { re: new RegExp(left + esc(t.match) + right, t.caseSensitive ? 'g' : 'gi'), t };
});

export function maskText(input) {
  if (input === null || input === undefined) return input;
  let s = String(input);
  s = s.replace(URL_RE, (m, scheme) => (scheme ? `https://${ADDRESS}` : ADDRESS));
  for (const { re, label } of ENTRY_RES) {
    s = s.replace(re, (m, i, whole) => prose(label, whole.slice(0, i)));
  }
  for (const { re, t } of TERM_RES) {
    s = s.replace(re, (m, i, whole) => (inIdentifier(whole, i, i + m.length) ? token(t.token, m) : prose(t.label, whole.slice(0, i))));
  }
  return s;
}

const ATTRS = ['title', 'aria-label', 'alt', 'placeholder'];
const SKIP = new Set(['SCRIPT', 'STYLE', 'TEXTAREA']);

// Masks every text node and every visible-text attribute under a node.
export function maskTree(node) {
  if (!node) return;
  if (node.nodeType === 3) {
    const v = maskText(node.nodeValue);
    if (v !== node.nodeValue) node.nodeValue = v;
    return;
  }
  if (node.nodeType === 1) {
    if (SKIP.has(String(node.tagName).toUpperCase())) return;
    for (const a of ATTRS) if (node.hasAttribute(a)) node.setAttribute(a, maskText(node.getAttribute(a)));
  }
  for (const c of Array.from(node.childNodes || [])) maskTree(c);
}

export function isVideo(loc = globalThis.location) {
  try {
    return Boolean(loc) && new URLSearchParams(loc.search).get('video') === '1';
  } catch {
    return false;
  }
}

// A link to another page of this site keeps video mode.
function keepMode(href) {
  if (!href || href.startsWith('#') || href.startsWith('//') || /^[a-z][a-z0-9+.-]*:/i.test(href)) return href;
  if (/[?&]video=1(&|#|$)/.test(href)) return href;
  const [path, hash] = href.split('#');
  return `${path}${path.includes('?') ? '&' : '?'}video=1${hash !== undefined ? `#${hash}` : ''}`;
}

// Runs once per page. Returns true when video mode is on.
export function applyVideoMode(doc = globalThis.document) {
  if (!doc || !isVideo()) return false;
  globalThis.__resurrectVideoMask = maskText;
  doc.title = maskText(doc.title);
  maskTree(doc.body || doc.documentElement);
  for (const a of doc.querySelectorAll('a[href]')) a.setAttribute('href', keepMode(a.getAttribute('href')));
  if (doc.documentElement && doc.documentElement.classList) doc.documentElement.classList.remove('video-pending');
  return true;
}
