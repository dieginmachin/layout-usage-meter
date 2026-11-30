// Layout Usage Meter for the browser.
// Runs only on Figma file pages (see manifest.json). It places the Island at
// the top of the canvas in its own transparent frame, tells it which file is
// open, and moves Figma to each email as you step through them.
(() => {
  if (window.__lumIsland) return;
  window.__lumIsland = true;

  const PAD = 14;                 // room for the Island's shadow
  const fileKey = (href) => {
    const m = /figma\.com\/(?:design|file)\/([A-Za-z0-9]+)(?:\/branch\/([A-Za-z0-9]+))?/.exec(href);
    return m ? m[2] || m[1] : null;
  };
  const getToken = () => new Promise((res) => chrome.storage.local.get('figmaToken', (v) => res((v && v.figmaToken) || '')));

  const frame = document.createElement('iframe');
  frame.src = chrome.runtime.getURL('island/index.html?host=ext');
  frame.title = 'Layout Usage Meter';
  frame.setAttribute('allowtransparency', 'true');
  frame.style.cssText = 'all:initial;position:fixed;top:8px;left:50%;transform:translateX(-50%);z-index:2147483000;border:0;background:transparent;color-scheme:normal;' +
    `width:${226 + PAD * 2}px;height:${38 + PAD}px;opacity:0;transition:opacity .35s ease`;
  document.documentElement.append(frame);
  const post = (m) => frame.contentWindow && frame.contentWindow.postMessage({ lumHost: m }, '*');

  // The Island animates its own shape: the frame grows at once and shrinks last.
  let size = { w: 226, h: 38, toast: false }, shrinkT;
  function resize(w, h, toast) {
    const W = Math.ceil(Math.max(w, toast ? 380 : 0) + PAD * 2), H = Math.ceil(h + PAD + (toast ? 64 : 0));
    const cw = parseFloat(frame.style.width), ch = parseFloat(frame.style.height);
    clearTimeout(shrinkT);
    frame.style.width = Math.max(W, cw) + 'px';
    frame.style.height = Math.max(H, ch) + 'px';
    if (W < cw || H < ch) shrinkT = setTimeout(() => { frame.style.width = W + 'px'; frame.style.height = H + 'px'; }, 520);
    size = { w, h, toast };
  }

  // Move Figma's camera to a frame without reloading the file.
  function reveal(url) {
    try {
      const u = new URL(url);
      if (fileKey(u.href) !== fileKey(location.href)) { window.open(url, '_blank', 'noopener'); return; }
      const here = new URL(location.href);
      here.searchParams.set('node-id', u.searchParams.get('node-id'));
      history.pushState(history.state, '', here.toString());
      window.dispatchEvent(new PopStateEvent('popstate', { state: history.state }));
    } catch { /* bad link */ }
  }

  let current = null;
  async function sendFile(force) {
    const key = fileKey(location.href);
    if (!key || (key === current && !force)) return;
    current = key;
    post({ type: 'file', key, url: location.href.split('?')[0], token: await getToken() });
  }

  window.addEventListener('message', (ev) => {
    if (ev.source !== frame.contentWindow || !ev.data || !ev.data.lum) return;
    const m = ev.data.lum;
    if (m.type === 'ready') { frame.style.opacity = '1'; sendFile(true); }
    else if (m.type === 'size') resize(m.w, m.h, m.toast);
    else if (m.type === 'reveal') reveal(m.url);
    else if (m.type === 'token') chrome.storage.local.set({ figmaToken: m.value });
  });

  // Figma is a single-page app: notice when another file opens in this tab.
  setInterval(() => sendFile(false), 1500);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) post({ type: 'refresh' }); });
  // ⌘⇧L / Ctrl+Shift+L opens the Island from anywhere in Figma.
  window.addEventListener('keydown', (e) => {
    if ((e.metaKey || e.ctrlKey) && e.shiftKey && e.key.toLowerCase() === 'l') { e.preventDefault(); e.stopPropagation(); post({ type: 'toggle' }); frame.focus(); }
  }, true);
})();
