// Starts the Island on its page: the web demo, the Mac app's panel, or the
// browser extension's frame (?host=mac / ?host=ext).
import { mountIsland } from './island.js';
const p = new URLSearchParams(location.search);
const host = p.get('host') === 'mac' ? 'mac' : p.get('host') === 'ext' ? 'ext' : 'web';
if (host !== 'web') document.body.classList.add('mac');
if (p.get('theme')) document.documentElement.dataset.theme = p.get('theme');
const lum = window.lum = mountIsland(document.getElementById('island'), { host, controls: host === 'web', sample: p.has('demo') ? true : false, restore: host !== 'ext' && !p.has('fresh'), token: window.__lumToken || '' });
// In the browser extension, the Figma tab around this frame says which file is open.
if (host === 'ext') {
  let current = null, token = '';
  window.addEventListener('message', async (ev) => {
    if (ev.source !== window.parent || !ev.data || !ev.data.lumHost) return;
    const m = ev.data.lumHost;
    if (m.type === 'file') {
      if ('token' in m) { token = m.token || ''; lum.setToken(token); }
      lum.setFileUrl(m.url);
      if (m.key === current) return;
      current = m.key;
      lum.clear();
      if (token) { try { await lum.loadFigma(m.key, token); } catch { lum.go('setup'); } }
    } else if (m.type === 'toggle') lum.toggle();
    else if (m.type === 'refresh') lum.refresh();
  });
  window.parent.postMessage({ lum: { type: 'ready' } }, '*');
}
