// graveyard.js v0.1 (T3538): on /graveyard, More opens that API's detail (vendor notice, source, replacement) as a
// dialog instead of leaving the page. Without this script More is a plain link to the API's own page.
// It makes no request and reads nothing but the page.
export function wire(doc) {
  for (const a of doc.querySelectorAll('a.more[data-dlg]')) {
    a.addEventListener('click', (e) => {
      const d = doc.getElementById(a.getAttribute('data-dlg'));
      if (!d || typeof d.showModal !== 'function') return;   // old browser: follow the link
      e.preventDefault();
      d.showModal();
      const close = d.querySelector('[data-close]');
      if (close) close.focus();
    });
  }
  for (const d of doc.querySelectorAll('dialog.dense')) {
    const close = d.querySelector('[data-close]');
    if (close) close.addEventListener('click', () => d.close());
    // a click on the dimmed area outside the box closes it too
    d.addEventListener('click', (e) => { if (e.target === d) d.close(); });
  }
}
if (typeof document !== 'undefined') wire(document);
