import { resurrect } from './engine/resurrect.js';
import { fieldRows } from './engine/fieldtable.js';
import { applyVideoMode, maskText, maskTree } from './video-mode.js';

const $ = (id) => document.getElementById(id);
let registry;
let catalog;
let links;

// Video mode (?video=1): names on screen are replaced by neutral labels. The engine always gets the
// real text: the paste box shows the masked text and the real text is kept here, in memory only.
const video = applyVideoMode(typeof document !== 'undefined' ? document : undefined);
let realPaste = null;
function setPaste(text) {
  realPaste = text;
  $('paste').value = video ? maskText(text) : text;
}
function getPaste() {
  const shown = $('paste').value;
  if (realPaste !== null && shown === (video ? maskText(realPaste) : realPaste)) return realPaste;
  return shown;
}

// The only network requests this page makes are the GETs below, for its own
// static files, when the page opens or an example button is pressed. They carry
// no pasted text. The Resurrect button runs the engine on the text in memory
// and makes no request at all (tests/privacy.test.js checks this).
async function load() {
  const [r, c, l] = await Promise.all([fetch('engine/registry.json'), fetch('engine/catalog.snapshot.json'), fetch('engine/foxapis-links.json')]);
  registry = await r.json();
  catalog = await c.json();
  links = await l.json();
  yard();
}

function el(tag, attrs = {}, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === 'class') e.className = v;
    else e.setAttribute(k, v);
  }
  for (const k of kids) e.append(k);
  return e;
}

// Text with identifiers that contain underscores: show those in code elements.
function rich(text) {
  const nodes = [];
  let last = 0;
  for (const m of String(text).matchAll(/[A-Za-z][A-Za-z0-9]*(?:_[A-Za-z0-9]+)+/g)) {
    if (m.index > last) nodes.push(document.createTextNode(text.slice(last, m.index)));
    nodes.push(el('code', {}, m[0]));
    last = m.index + m[0].length;
  }
  if (last < text.length) nodes.push(document.createTextNode(text.slice(last)));
  return nodes;
}

// Every control gets both a tooltip and an accessible name.
function btn(label, tip, { name, ...attrs } = {}) {
  return el('button', { type: 'button', title: tip, 'aria-label': name || tip, ...attrs }, label);
}

// A link to a page of this site (same tab), with a title and an aria-label like the others (T3538).
function intLink(href, text, tip) {
  return el('a', { href, title: tip, 'aria-label': tip }, text);
}

function extLink(url, text, tip) {
  return el('a', { href: url, target: '_blank', rel: 'noopener noreferrer', title: `${tip} (opens in a new tab)`, 'aria-label': `${tip}, opens in a new tab` }, text);
}

function endpointLink(path) {
  const hit = links && links.endpoints.find((e) => e.path === path);
  return hit ? extLink(hit.url, hit.label, hit.label) : null;
}

function altLink(apiId) {
  const hit = links && links.alternatives.find((e) => e.api === apiId);
  return hit ? extLink(hit.url, hit.label, hit.label) : null;
}

function mappedPath(m) {
  const api = registry.apis.find((a) => a.id === m.api);
  const ep = api && api.endpoints.find((e) => e.id === m.endpoint);
  return ep && ep.mapping ? ep.mapping.foxapis.path : null;
}

function yard() {
  const list = $('yard-list');
  if (!list) return;
  list.replaceChildren();
  // T3538: one row per API (name | status dot and date | More); More opens the vendor notice, its source and the
  // replacement in the dialog #yard-dlg.
  for (const a of registry.apis) {
    const more = btn('More', `More on ${a.name}: the vendor notice, its source and the replacement`, { name: `More on ${a.name}`, class: 'more', 'aria-haspopup': 'dialog' });
    more.addEventListener('click', () => yardDetail(a, more));
    list.append(el('li', {}, el('span', { class: 'nm' }, a.name), statusLine(a), more));
  }
  if (video) maskTree(list);
}

function statusLine(a) {
  const s = el('span', { class: 'st' }, el('span', { class: `dot ${a.status}`, 'aria-hidden': 'true' }), a.status);
  if (a.date) s.append(' ', el('span', { class: 'd' }, a.date));
  return s;
}

// The replacement in three words, as the API's own page title says it (scripts/dead-pages.mjs replacementWord).
function replacementWord(a) {
  const mapped = a.endpoints.filter((e) => e.mapping);
  if (!mapped.length) return 'no FoxAPIs equivalent';
  return mapped.every((e) => e.mapping.verification && e.mapping.verification.status === 'unverified') ? 'replacement unverified' : 'working replacement';
}

function yardDetail(a, opener) {
  const d = $('yard-dlg');
  if (!d) return;
  const close = btn('Close', 'Close this detail', { name: `Close the detail for ${a.name}`, class: 'more close' });
  close.addEventListener('click', () => { d.close(); if (opener.focus) opener.focus(); });
  const page = intLink(`/dead/${a.id}/`, `Read the page for ${a.name}`, `The page for ${a.name}: what ended, the old call, the revived code`);
  d.replaceChildren(
    el('h3', { id: 'yard-dlg-h' }, a.name),
    el('p', {}, statusLine(a)),
    el('p', {}, el('span', { class: 'lbl' }, 'Vendor notice: '), a.summary),
    el('p', {}, el('span', { class: 'lbl' }, 'Source: '), extLink(a.source.url, "the vendor's page", `Vendor notice for ${a.name}`), `, read ${a.source.read_on}`),
    el('p', {}, el('span', { class: 'lbl' }, 'Replacement: '), `${replacementWord(a)}. `, page),
    el('p', {}, close),
  );
  if (video) maskTree(d);
  if (typeof d.showModal === 'function') d.showModal();
  else d.setAttribute('open', '');
  close.focus();
}

function card(m, reduced) {
  const state = m.mapped ? 'alive' : m.status === 'ended' ? 'dead' : 'buried';
  const c = el('article', { class: `card ${state}${m.mapped && !reduced ? ' rise' : ''}` });
  const stamp = m.mapped ? 'Resurrected' : m.status === 'ended' ? 'R.I.P.' : m.status === 'scheduled' ? 'Ending soon' : 'Moved';
  c.append(el('span', { class: 'stamp' }, stamp));
  c.append(el('h3', {}, `${m.apiName}${m.endpointName ? ': ' + m.endpointName : ''}`));
  c.append(el('p', {}, `Line ${m.line}. ${m.label}. `, extLink(m.source, 'Source notice', `Vendor notice for ${m.apiName}`)));
  const path = m.mapped ? mappedPath(m) : null;
  const target = path ? endpointLink(path) : null;
  const small = el('p', { class: 'small' }, m.mapped ? 'A matching FoxAPIs endpoint exists. Replacement code is below. ' : m.unverified ? 'Not rewritten: the FoxAPIs replacement is unverified. Your code is left as it is.' : 'Stays buried: no FoxAPIs equivalent. Your code is left as it is.');
  if (target) small.append(target);
  c.append(small);
  c.append(el('div', { class: 'beam', 'aria-hidden': 'true' }));
  return c;
}

function copyButton(text) {
  const b = btn('Copy', 'Copy this code to the clipboard', { class: 'ghost copy', name: 'Copy this code' });
  b.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(text);
      b.textContent = 'Copied';
    } catch {
      b.textContent = 'Select the code and copy it';
    }
    setTimeout(() => (b.textContent = 'Copy'), 2000);
  });
  return b;
}

function codePanel(text) {
  const wrap = el('div');
  wrap.append(copyButton(text), el('pre', {}, el('code', {}, text)));
  return wrap;
}

function table(headers, rows) {
  const t = el('table');
  const head = el('tr');
  for (const h of headers) head.append(el('th', { scope: 'col' }, h));
  t.append(head);
  for (const r of rows) {
    const tr = el('tr');
    for (const c of r) tr.append(el('td', {}, el('code', {}, String(c))));
    t.append(tr);
  }
  return t;
}

function render(r) {
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const out = $('out');
  const cards = $('cards');
  out.replaceChildren();
  cards.replaceChildren();
  const mapped = r.matches.filter((m) => m.mapped).length;
  const unmapped = r.matches.length - mapped;
  $('summary').textContent = r.matches.length
    ? `Found ${r.matches.length} call(s) to ended or ending APIs: ${mapped} with a FoxAPIs equivalent, ${unmapped} without.`
    : 'No known dead API found. Your code is returned unchanged.';
  for (const m of r.matches) cards.append(card(m, reduced));

  if (r.matches.length) {
    out.append(el('h3', {}, 'Your code, rewritten'), codePanel(r.code));
  }
  if (r.snippets.length) {
    const tabs = el('div', { class: 'tabs', role: 'tablist', 'aria-label': 'Replacement language' });
    const panel = el('div', { role: 'tabpanel' });
    const snippet = r.snippets[0];
    const kinds = [['js', 'JavaScript'], ['py', 'Python'], ['curl', 'curl']];
    const show = (k) => {
      for (const b of tabs.children) b.setAttribute('aria-selected', String(b.dataset.k === k));
      panel.replaceChildren(codePanel(snippet[k]));
      if (video) maskTree(panel);
    };
    for (const [k, label] of kinds) {
      const b = btn(label, `Show the ${label} replacement`, { role: 'tab', 'data-k': k, 'aria-selected': 'false', name: `${label} replacement code` });
      b.addEventListener('click', () => show(k));
      tabs.append(b);
    }
    const tlink = endpointLink(snippet.target.split(' ')[1]);
    const alt = altLink(snippet.api);
    const heading = el('h3', {}, `Replacement for ${snippet.target}`);
    const refs = el('p', { class: 'small' });
    if (tlink) refs.append(tlink);
    if (alt) refs.append(tlink ? ' and ' : '', alt);
    out.append(heading, el('p', { class: 'small' }, ...rich(snippet.credits)));
    if (refs.childNodes.length) out.append(refs);
    out.append(tabs, panel);
    show('js');
    const api = registry.apis.find((a) => a.id === snippet.api);
    const ep = api.endpoints.find((e) => e.id === snippet.endpoint);
    const rows = fieldRows(ep);
    if (rows.length) {
      out.append(el('h3', {}, 'Field mapping'), table(['Old field', 'FoxAPIs field', 'Rule', 'Basis'], rows.map((x) => [x.old, x.rule === 'null' ? `none: ${x.note}` : x.new, x.rule, x.basis])));
    }
  }
  if (r.changes.length) {
    out.append(el('h3', {}, 'What changed'), el('ul', {}, ...r.changes.map((c) => el('li', {}, el('code', {}, c)))));
  }
  if (r.unmapped.length) {
    out.append(el('h3', {}, 'Stays buried'), el('ul', {}, ...r.unmapped.map((u) => el('li', {}, ...rich(u.reason)))));
  }
  if (r.notes.length) {
    out.append(el('h3', {}, 'Notes'), el('ul', { class: 'notes' }, ...r.notes.map((n) => el('li', {}, ...rich(n)))));
  }
  const res = $('result');
  if (video) maskTree(res);
  res.hidden = false;
  res.focus();
}

$('clear').addEventListener('click', () => {
  realPaste = null;
  $('paste').value = '';
  $('result').hidden = true;
  $('paste').focus();
});

$('go').addEventListener('click', () => {
  if (!registry) return;
  try {
    render(resurrect(getPaste(), { registry, catalog, language: $('lang').value }));
  } catch (e) {
    $('summary').textContent = e.status === 413 ? 'That is larger than 100 KB. Paste a smaller piece.' : 'Something went wrong. Try a smaller piece of code.';
    $('result').hidden = false;
  }
});

for (const b of document.querySelectorAll('[data-example]')) {
  b.addEventListener('click', async () => {
    const res = await fetch(`examples/${b.dataset.example}`);
    setPaste(await res.text());
    const ext = b.dataset.example.split('.').pop();
    $('lang').value = ext === 'py' ? 'py' : 'js';
    $('go').click();
  });
}

// In video mode a paste replaces the box with the masked text and keeps the real text for the engine.
if (video) {
  $('paste').addEventListener('paste', (e) => {
    const text = e.clipboardData && e.clipboardData.getData('text/plain');
    if (typeof text !== 'string') return;
    e.preventDefault();
    setPaste(text);
  });
}

load();
