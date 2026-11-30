// The try-it box on /dead/<id>/ pages.
// One GET to a fixed path under /compat/ on this site, in sample mode, per click.
// It reads no input, sends no key, never retries, and prints with textContent only.
const SAMPLE = { 'X-Resurrect-Sample': '1' };

// In video mode (?video=1) /video-mode.js sets this, and the printed answer has its names replaced.
const shown = (text) => (typeof globalThis.__resurrectVideoMask === 'function' ? globalThis.__resurrectVideoMask(text) : text);

// The route is fixed by the page build. Anything else is refused.
function allowed(route) {
  return typeof route === 'string' && route.startsWith('/compat/') && !route.includes('//') && !route.includes(':');
}

function wire(button) {
  const route = button.getAttribute('data-try-route');
  const status = document.querySelector('[data-try-status]');
  const body = document.querySelector('[data-try-body]');
  if (!status || !body) return;
  if (!allowed(route)) {
    status.textContent = 'This button points at an address it will not call, so it does nothing.';
    return;
  }
  let busy = false;
  button.addEventListener('click', async () => {
    if (busy) return;
    busy = true;
    body.hidden = true;
    status.textContent = 'Sending one request. The answer will be a recorded sample, not live data.';
    try {
      const res = await fetch(route, { headers: SAMPLE });
      let data = null;
      try { data = JSON.parse(await res.text()); } catch { data = null; }
      if (res.status >= 200 && res.status < 300) {
        const isSample = Boolean(data && data._resurrect && data._resurrect.sample === true);
        status.textContent = shown(`Status ${res.status}. ${isSample ? 'Recorded sample, not live data.' : 'The answer did not label itself as a sample, so do not read it as one.'}`);
        body.textContent = shown(data === null ? 'The answer was not JSON.' : JSON.stringify(data, null, 2));
        body.hidden = false;
      } else {
        const detail = data && typeof data.detail === 'string' ? data.detail : 'No detail was given.';
        status.textContent = shown(`Status ${res.status}. ${detail} Nothing was retried.`);
      }
    } catch {
      status.textContent = 'The request did not go through. Nothing was retried.';
    }
    busy = false;
  });
}

for (const b of document.querySelectorAll('[data-try-route]')) wire(b);
