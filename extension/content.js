// Layout Usage Meter for the browser.
// Runs only on Figma file pages (see manifest.json). It puts the Island at
// the top of the canvas, reads the open file through Figma's API with your
// token, and moves Figma to each email as you step through them.
(() => {
  if (window.__lumIsland) return;
  window.__lumIsland = true;

  const fileKey = (href) => {
    const m = /figma\.com\/(?:design|file)\/([A-Za-z0-9]+)(?:\/branch\/([A-Za-z0-9]+))?/.exec(href);
    return m ? m[2] || m[1] : null;
  };
  const getToken = () => new Promise((res) => chrome.storage.local.get('figmaToken', (v) => res((v && v.figmaToken) || '')));
  const setToken = (t) => chrome.storage.local.set({ figmaToken: t });

  // A shadow root keeps Figma's styles and ours apart.
  const host = document.createElement('div');
  host.id = 'layout-usage-meter';
  host.style.cssText = 'all:initial;position:fixed;top:0;left:0;width:0;height:0;z-index:2147483000';
  const shadow = host.attachShadow({ mode: 'open' });
  const css = document.createElement('link');
  css.rel = 'stylesheet';
  css.href = chrome.runtime.getURL('island/island.css');
  const mount = document.createElement('div');
  shadow.append(css, mount);
  document.documentElement.append(host);

  // Move Figma's camera to a frame without reloading: Figma follows the
  // node-id in its URL on history navigation.
  function reveal(url) {
    try {
      const u = new URL(url);
      if (fileKey(u.href) !== fileKey(location.href)) { location.assign(url); return; }
      const here = new URL(location.href);
      here.searchParams.set('node-id', u.searchParams.get('node-id'));
      history.pushState(history.state, '', here.toString());
      window.dispatchEvent(new PopStateEvent('popstate', { state: history.state }));
    } catch { /* bad link: ignore */ }
  }

  import(chrome.runtime.getURL('island/island.js')).then(async ({ mountIsland }) => {
    let token = await getToken();
    let current = null;
    const lum = mountIsland(mount, {
      host: 'ext',
      controls: false,
      restore: false,
      token,
      fileUrl: location.href,
      keyScope: () => document.activeElement === host,
      bridge: (msg) => {
        if (msg.type === 'reveal') reveal(msg.url);
        else if (msg.type === 'token') { token = msg.value; setToken(token); }
      },
    });
    window.__lum = lum;

    async function watch() {
      const key = fileKey(location.href);
      if (!key || key === current) return;
      current = key;
      lum.setFileUrl(location.href);
      lum.clear();
      if (!token) return; // the pill asks "Watch this file?"; the token is asked once
      try { await lum.loadFigma(key, token); }
      catch (e) { lum.go('setup'); }
    }
    watch();
    // Figma is a single-page app: notice when another file opens in this tab.
    setInterval(watch, 1500);
    // Recount when you come back to the tab.
    document.addEventListener('visibilitychange', () => { if (!document.hidden && token) lum.refresh(); });
  });
})();
