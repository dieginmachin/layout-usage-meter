// Layout Usage Meter: the app. Everything happens in this tab. Files are
// read with FileReader, Figma is called straight from the browser, and the
// only thing kept is the list of modules per email, in localStorage.
import { emailFromHTML, meter, toCSV, typeLabel, typeColor, readFigmaFile, fetchFigmaFile, parseFigmaUrl, DEFAULTS } from '../src/core/index.js';
import { wire } from './wire.js';

const $ = (s, el = document) => el.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const KEY = 'lum:v1';
const PALETTE = ['#2383e2', '#d9730d', '#0f7b6c', '#ad1a72', '#6940a5', '#dfab01', '#0b6e99', '#e03e3e', '#64473a', '#787774'];
const STATUS = { overused: 'Overused', resting: 'Resting', new: 'New', steady: 'Steady' };
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

const params = new URLSearchParams(location.search);
const state = { emails: [], sources: [], view: 'meter', sel: null, window: DEFAULTS.window, threshold: DEFAULTS.threshold, month: null, menu: false, modal: null, busy: '' };

function load() {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) || 'null');
    if (saved && Array.isArray(saved.emails)) Object.assign(state, { emails: saved.emails, sources: saved.sources || [], window: saved.window || DEFAULTS.window, threshold: saved.threshold || DEFAULTS.threshold });
  } catch { /* storage blocked: the app still works for this visit */ }
  try { const t = localStorage.getItem('lum:theme'); if (t) document.documentElement.dataset.theme = t; } catch {}
  if (params.get('theme')) document.documentElement.dataset.theme = params.get('theme');
  if (['meter', 'calendar', 'modules'].includes(params.get('view'))) state.view = params.get('view');
}
function save() {
  try { localStorage.setItem(KEY, JSON.stringify({ emails: state.emails, sources: state.sources, window: state.window, threshold: state.threshold })); } catch {}
}

let report = null;
let colors = new Map();
function recompute() {
  report = meter(state.emails, { window: state.window, threshold: state.threshold });
  colors = new Map();
  for (const s of report.sends) if (!colors.has(s.layout)) colors.set(s.layout, PALETTE[colors.size % PALETTE.length]);
  if (state.sel && !report.layouts.some((L) => L.id === state.sel)) state.sel = null;
  if (!state.month) {
    const last = [...report.sends].reverse().find((s) => s.date);
    state.month = (last ? last.date : new Date().toISOString()).slice(0, 7);
  }
}

const fmtDate = (iso) => { if (!iso) return 'No date'; const [y, m, d] = iso.split('-').map(Number); return `${MONTHS[m - 1].slice(0, 3)} ${d}, ${y}`; };
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;

function toast(msg, ms = 2600) {
  document.querySelectorAll('.toast').forEach((t) => t.remove());
  const t = document.createElement('div');
  t.className = 'toast'; t.setAttribute('role', 'status'); t.textContent = msg;
  document.body.append(t);
  setTimeout(() => t.remove(), ms);
}

/* ---------- adding emails ---------- */

function addSource(label, kind, emails) {
  const id = `${kind}:${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
  const known = new Set(state.emails.map((e) => e.id));
  const fresh = emails.filter((e) => e.modules.length && !known.has(e.id)).map((e) => ({ ...e, src: id }));
  if (!fresh.length) return 0;
  state.sources.push({ id, label, kind });
  state.emails.push(...fresh);
  state.month = null;
  save();
  return fresh.length;
}

async function addFiles(fileList) {
  const files = [...fileList].filter((f) => /\.html?$/i.test(f.name) || f.type === 'text/html');
  if (!files.length) { toast('Those are not HTML files. Export your emails as .html, or connect Figma.'); return; }
  state.busy = `Reading ${plural(files.length, 'email')}…`; render();
  const emails = [];
  for (const f of files) {
    const html = await f.text();
    const path = f.webkitRelativePath || f.name;
    emails.push(emailFromHTML(html, { name: f.name, id: `html:${path}:${f.size}`, date: new Date(f.lastModified).toISOString().slice(0, 10) }));
  }
  const folder = files[0].webkitRelativePath ? files[0].webkitRelativePath.split('/')[0] : null;
  const n = addSource(folder || (files.length === 1 ? files[0].name : `${files.length} HTML files`), 'html', emails);
  state.busy = '';
  toast(n ? `Metered ${plural(n, 'email')}.` : 'Those emails are already here.');
  render();
}

async function addSample() {
  state.busy = 'Loading the sample library…'; render();
  try {
    const base = new URL('../samples/', import.meta.url);
    const man = await (await fetch(new URL('manifest.json', base))).json();
    const emails = await Promise.all(man.emails.map(async (e) => emailFromHTML(await (await fetch(new URL(e.file, base))).text(), { name: e.file, id: `sample:${e.file}` })));
    state.emails = state.emails.filter((e) => !e.id.startsWith('sample:'));
    state.sources = state.sources.filter((s) => s.kind !== 'sample');
    const n = addSource('Sample library', 'sample', emails);
    state.busy = '';
    if (!params.has('quiet')) toast(`Loaded ${plural(n, 'sample email')}. The brand is made up.`);
  } catch (e) {
    state.busy = '';
    toast('Could not load the samples. Run the app from a web server (npm start).');
  }
  render();
}

async function addFigma(link, token) {
  const key = parseFigmaUrl(link);
  if (!key) throw new Error('That does not look like a Figma file link.');
  if (!token) throw new Error('Paste a Figma personal access token.');
  const file = await fetchFigmaFile(key, token.trim());
  const emails = readFigmaFile(file, { fileKey: key });
  if (!emails.length) throw new Error('No email frames found. Emails are frames 320 to 900 wide and taller than they are wide.');
  state.emails = state.emails.filter((e) => !e.id.startsWith(`figma:${key}:`));
  const n = addSource(file.name || 'Figma file', 'figma', emails);
  return n;
}

function removeSource(id) {
  state.emails = state.emails.filter((e) => e.src !== id);
  state.sources = state.sources.filter((s) => s.id !== id);
  state.month = null; state.sel = null;
  save(); render();
}

function download(name, text, type) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type }));
  a.download = name;
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

/* ---------- views ---------- */

function sidebar() {
  const counts = new Map();
  for (const e of state.emails) counts.set(e.src, (counts.get(e.src) || 0) + 1);
  const srcColor = { html: '#d9730d', figma: '#6940a5', sample: '#0f7b6c' };
  return `<aside class="side">
    <div class="brand"><span class="brand-mark" aria-hidden="true"><i></i><i></i><i></i></span>Layout Usage Meter</div>
    <nav class="nav" aria-label="Views">
      ${[['meter', 'Meter', '1'], ['calendar', 'Calendar', '2'], ['modules', 'Modules', '3']].map(([v, l, k]) => `<a role="button" tabindex="0" data-act="view" data-v="${v}" class="${state.view === v ? 'on' : ''}" ${state.view === v ? 'aria-current="page"' : ''}>${l}<span class="kbd">${k}</span></a>`).join('')}
    </nav>
    <h4>Sources</h4>
    ${state.sources.map((s) => `<div class="src" style="--c:${srcColor[s.kind] || '#787774'}"><i class="dot"></i><span title="${esc(s.label)}">${esc(s.label)}</span><em>${counts.get(s.id) || 0}</em><button data-act="rm" data-id="${esc(s.id)}" aria-label="Remove ${esc(s.label)}" title="Remove">×</button></div>`).join('')}
    <button class="btn wide" data-act="pick">+ Add HTML emails</button>
    <button class="btn wide" data-act="pickdir">+ Add a folder</button>
    <button class="btn wide" data-act="figma">+ Connect a Figma file</button>
    ${state.sources.some((s) => s.kind === 'sample') ? '' : '<button class="btn wide" data-act="sample">+ Load the sample library</button>'}
    <h4>How to judge</h4>
    <div class="set"><label for="win">Recent sends <b>${state.window}</b></label><input id="win" type="range" min="4" max="30" step="1" value="${state.window}" data-set="window"></div>
    <div class="set"><label for="thr">Overused at <b>${state.threshold}%</b></label><input id="thr" type="range" min="10" max="80" step="5" value="${state.threshold}" data-set="threshold"></div>
    <div class="side-foot">Runs in this tab. Your emails are never uploaded.<br><a href="../">About</a> · <a href="https://github.com/dieginmachin/layout-usage-meter" target="_blank" rel="noopener">Source on GitHub</a></div>
  </aside>`;
}

function toolbar(title, sub, extra = '') {
  return `<div class="toolbar"><h1>${title}</h1><span class="sub">${sub}</span><span class="spacer"></span>${extra}
    ${state.emails.length ? '<button class="btn" data-act="menu" aria-haspopup="menu" aria-expanded="' + state.menu + '">Export</button>' : ''}
    <button class="icon-btn" data-act="theme" aria-label="Switch light or dark" title="Light / dark">◐</button>
    ${state.menu ? '<div class="menu" role="menu"><button role="menuitem" data-act="csv">Layouts as CSV</button><button role="menuitem" data-act="json">Full report as JSON</button><button role="menuitem" data-act="clear">Clear everything</button></div>' : ''}
  </div>`;
}

function emptyView() {
  const demo = [['header', 'hero', 'grid-3', 'cta', 'footer'], ['header', 'text', 'cta', 'footer'], ['header', 'hero', 'feature', 'feature', 'reviews', 'footer'], ['header', 'offer', 'hero', 'grid-2', 'footer']];
  return `${toolbar('Meter', '')}
  <div class="page"><div class="empty">
    <div class="heroWires">${demo.map((m, i) => `<span style="--c:${PALETTE[i]}">${wire(m)}</span>`).join('')}</div>
    <h2>Which layouts do you keep sending?</h2>
    <p>Drop your sent emails here. The meter reads each one, names its layout, and shows what is overused, what is resting, and what to send next.</p>
    <div class="drop">
      <div class="acts">
        <button class="btn primary" data-act="pick">Choose HTML emails</button>
        <button class="btn" data-act="figma">Connect a Figma file</button>
        <button class="btn" data-act="sample">Try the sample library</button>
      </div>
      <small>${state.busy ? esc(state.busy) : 'Or drag a folder of .html files anywhere on this page. Nothing leaves your browser.'}</small>
    </div>
  </div></div>`;
}

function meterView() {
  const r = report;
  const top = r.layouts[0];
  const over = r.layouts.filter((L) => L.status === 'overused');
  const vColor = r.variety >= 60 ? 'var(--green)' : r.variety >= 40 ? 'var(--amber)' : 'var(--red)';
  const next = r.next[0];
  const nextCard = over.length
    ? `<div class="next warn"><span style="--c:${colors.get(over[0].id)}">${wire(over[0].modules)}</span><div class="copy"><div class="eyebrow">Overused</div><div class="t">${esc(over[0].name)}</div><div class="d">It ran ${over[0].recent} of your last ${r.window} sends (${Math.round(over[0].recentShare)}%). Your line is ${r.threshold}%.${next ? ` Try <b>${esc(next.name)}</b> next: it has rested ${plural(next.sendsSince, 'send')}.` : ''}</div></div>${next ? `<div class="alts">${r.next.map((n) => `<button data-act="sel" data-id="${n.id}" style="--c:${colors.get(n.id)}" title="${esc(n.name)}" aria-label="Open ${esc(n.name)}">${wire(n.modules)}</button>`).join('')}</div>` : ''}</div>`
    : next ? `<div class="next"><span style="--c:${colors.get(next.id)}">${wire(next.modules)}</span><div class="copy"><div class="eyebrow">Next send</div><div class="t">${esc(next.name)}</div><div class="d">Nothing is overused. This one has rested ${plural(next.sendsSince, 'send')}${next.lastUsed ? `, last used ${fmtDate(next.lastUsed)}` : ''}.</div></div></div>` : '';

  return `${toolbar('Meter', `${plural(r.total, 'send')} · judging the last ${r.window}`)}
  <div class="page"><div class="page-inner">
    <div class="tiles">
      <div class="tile"><div class="k">Variety, last ${r.window} sends</div><div class="v">${r.variety}<small>%</small></div><div class="gauge" style="--g:${vColor}"><i style="width:${r.variety}%"></i></div><div class="n">${plural(r.uniqueRecent, 'layout')} across ${plural(r.window, 'send')}${r.streak ? ` · same layout ${r.streak} sends running` : ''}</div></div>
      <div class="tile"><div class="k">Sends metered</div><div class="v">${r.total}</div><div class="n">${r.sends[0] && r.sends[0].date ? `since ${fmtDate(r.sends[0].date)}` : 'in the order added'}</div></div>
      <div class="tile"><div class="k">Layouts you own</div><div class="v">${r.summary.layouts}</div><div class="n">${r.summary.resting} resting</div></div>
      <div class="tile ${over.length ? 'bad' : ''}"><div class="k">Overused</div><div class="v">${over.length}</div><div class="n">${top ? `top layout: ${Math.round(top.recentShare)}% of recent` : ''}</div></div>
    </div>
    ${nextCard}
    <div class="sect-h"><h2>Layouts</h2><span>bar = share of the last ${r.window} sends · tick = your ${r.threshold}% line</span></div>
    <div class="rows" role="list">
      ${r.layouts.map((L) => `<button role="listitem" class="lrow ${state.sel === L.id ? 'on' : ''}" data-act="sel" data-id="${L.id}" style="--c:${colors.get(L.id)}">
        ${wire(L.modules)}
        <span><span class="nm" style="display:block">${esc(L.name)}</span><span class="id">${L.id}</span></span>
        <span class="bar"><i style="width:${Math.min(100, L.recentShare)}%"></i><u style="--at:${r.threshold}%"></u></span>
        <span class="num">${L.recent}<small>/${r.window}</small></span>
        <span class="when">${L.lastUsed ? fmtDate(L.lastUsed) : `${L.count} total`}</span>
        <span class="pill ${L.status}">${STATUS[L.status]}</span>
      </button>`).join('')}
    </div>
  </div></div>`;
}

function panel() {
  const L = report.layouts.find((x) => x.id === state.sel);
  if (!L) return '';
  const c = colors.get(L.id);
  const sends = report.sends.filter((s) => s.layout === L.id).reverse();
  const winStart = report.total - report.window;
  return `<aside class="panel" style="--c:${c}" aria-label="Layout details">
    <div class="panel-h"><h3>${esc(L.name)}</h3><button class="icon-btn" data-act="close" aria-label="Close">×</button></div>
    <span class="pill ${L.status}">${STATUS[L.status]}</span> <span class="mono" style="color:var(--fg3);font-size:12px;margin-left:6px">${L.id}</span>
    ${wire(L.modules)}
    <dl>
      <dt>Last ${report.window} sends</dt><dd>${L.recent} (${Math.round(L.recentShare)}%)</dd>
      <dt>All time</dt><dd>${L.count} of ${report.total} (${Math.round(L.share)}%)</dd>
      <dt>Last used</dt><dd>${L.lastUsed ? fmtDate(L.lastUsed) : 'No date'}</dd>
      <dt>Sends since</dt><dd>${L.sendsSince}</dd>
    </dl>
    <h4>Every send, oldest to newest</h4>
    <div class="strip" title="Underlined sends are the recent window">${report.sends.map((s, i) => `<i class="${s.layout === L.id ? 'on' : ''} ${i >= winStart ? 'win' : ''}"></i>`).join('')}</div>
    <h4>Modules, top to bottom</h4>
    <div class="chips">${L.modules.map((m) => `<span class="chip" style="--c:${typeColor(m)}">${esc(typeLabel(m))}</span>`).join('')}</div>
    <h4>Sends with this layout</h4>
    ${sends.map((s) => `<div class="send"><time>${s.date || '—'}</time><span title="${esc(s.name)}">${esc(s.name)}</span>${s.url ? `<a href="${esc(s.url)}" target="_blank" rel="noopener">Figma ↗</a>` : ''}</div>`).join('')}
  </aside>`;
}

function calendarView() {
  const [y, m] = state.month.split('-').map(Number);
  const first = new Date(Date.UTC(y, m - 1, 1));
  const start = new Date(first); start.setUTCDate(1 - ((first.getUTCDay() + 6) % 7));
  const byDay = new Map();
  for (const s of report.sends) if (s.date) byDay.set(s.date, [...(byDay.get(s.date) || []), s]);
  const today = new Date().toISOString().slice(0, 10);
  const status = new Map(report.layouts.map((L) => [L.id, L.status]));
  const names = new Map(report.layouts.map((L) => [L.id, L.name]));
  let cells = '';
  const weeks = Math.ceil(((first.getUTCDay() + 6) % 7 + new Date(Date.UTC(y, m, 0)).getUTCDate()) / 7);
  const inMonth = new Set();
  for (let i = 0; i < weeks * 7; i++) {
    const d = new Date(start); d.setUTCDate(start.getUTCDate() + i);
    const iso = d.toISOString().slice(0, 10);
    const out = d.getUTCMonth() !== m - 1;
    const evs = byDay.get(iso) || [];
    if (!out) evs.forEach((s) => inMonth.add(s.layout));
    cells += `<div class="day ${out ? 'out' : ''} ${iso === today ? 'today' : ''}"><span class="dn">${d.getUTCDate()}</span>${evs.map((s) => `<button class="ev ${status.get(s.layout) === 'overused' ? 'over' : ''}" data-act="sel" data-id="${s.layout}" style="--c:${colors.get(s.layout)}" title="${esc(s.name)}"><span class="t">${esc(s.name)}</span><span class="tm">${esc(names.get(s.layout))}</span></button>`).join('')}</div>`;
  }
  const undated = report.sends.filter((s) => !s.date).length;
  const nav = `<button class="icon-btn" data-act="month" data-d="-1" aria-label="Previous month">‹</button><button class="btn" data-act="latest">Latest</button><button class="icon-btn" data-act="month" data-d="1" aria-label="Next month">›</button>`;
  return `${toolbar(`${MONTHS[m - 1]} ${y}`, 'each send, coloured by layout', nav)}
  <div class="cal">
    <div class="legend">${[...inMonth].map((id) => `<span style="--c:${colors.get(id)}">${esc(names.get(id))}</span>`).join('') || 'No sends this month.'}</div>
    <div class="dows">${['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((d) => `<div>${d}</div>`).join('')}</div>
    <div class="month">${cells}</div>
    ${undated ? `<div class="undated">${plural(undated, 'email')} without a date ${undated === 1 ? 'is' : 'are'} not on the calendar. Put a date in the file or frame name, like 2026-11-24.</div>` : ''}
  </div>`;
}

function modulesView() {
  const r = report;
  return `${toolbar('Modules', 'how often each kind of block appears')}
  <div class="page"><div class="page-inner">
    <div class="sect-h"><h2>Modules</h2><span>share of sends that include it</span></div>
    <div class="rows">${r.modules.map((mod) => `<div class="mrow" style="--c:${typeColor(mod.type)}">
      <span class="nm">${esc(typeLabel(mod.type))}</span>
      <span class="two"><span class="bar"><i style="width:${mod.recentShare}%;background:var(--fg)"></i></span><span class="bar all"><i style="width:${mod.share}%"></i></span></span>
      <span class="num"><b>${Math.round(mod.recentShare)}%</b> recent<br>${Math.round(mod.share)}% all time</span>
    </div>`).join('')}</div>
    <div class="key"><span>last ${r.window} sends</span><span class="all">all ${r.total} sends</span></div>
  </div></div>`;
}

function figmaModal() {
  const m = state.modal;
  return `<div class="overlay" data-act="overlay"><form class="modal" id="figmaForm" role="dialog" aria-modal="true" aria-labelledby="fgh">
    <h3 id="fgh">Connect a Figma file</h3>
    <p>The meter asks Figma for the file from this tab and reads the frames that look like emails. The token is used for this one request and is not saved.</p>
    <div class="field"><label for="fgLink">File link</label><input id="fgLink" name="link" placeholder="https://www.figma.com/design/…" value="${esc(m.link || '')}" autocomplete="off" required></div>
    <div class="field"><label for="fgTok">Personal access token</label><input id="fgTok" name="token" type="password" placeholder="figd_…" autocomplete="off" required></div>
    <p style="margin:0">Make one in Figma: Settings → Security → Personal access tokens, with the scope <b>File content: read</b>.</p>
    ${m.error ? `<div class="err" role="alert">${esc(m.error)}</div>` : ''}
    <div class="modal-foot"><button type="button" class="btn" data-act="closeModal">Cancel</button><button class="btn primary" ${m.busy ? 'disabled' : ''}>${m.busy ? 'Reading…' : 'Read file'}</button></div>
  </form></div>`;
}

function render() {
  recompute();
  const keep = $('.page') ? $('.page').scrollTop : 0;
  const body = !state.emails.length ? emptyView() : state.view === 'calendar' ? calendarView() : state.view === 'modules' ? modulesView() : meterView();
  $('#app').innerHTML = `<div class="shell">${sidebar()}<main class="main">${body}</main>${state.emails.length ? panel() : ''}</div>${state.modal ? figmaModal() : ''}`;
  if ($('.page')) $('.page').scrollTop = keep;
  if (state.modal && !state.modal.busy) { const f = $('#fgLink'); if (f && !f.value) f.focus(); else if ($('#fgTok')) $('#fgTok').focus(); }
}

/* ---------- events ---------- */

document.addEventListener('click', (ev) => {
  const el = ev.target.closest('[data-act]');
  if (state.menu && (!el || el.dataset.act !== 'menu')) { state.menu = false; if (!el) { render(); return; } }
  if (!el) return;
  const act = el.dataset.act;
  if (act === 'overlay') { if (ev.target === el) { state.modal = null; render(); } return; }
  if (act === 'view') state.view = el.dataset.v;
  else if (act === 'sel') state.sel = state.sel === el.dataset.id && state.view === 'meter' ? null : el.dataset.id;
  else if (act === 'close') state.sel = null;
  else if (act === 'pick') { $('#pick').click(); return; }
  else if (act === 'pickdir') { $('#pickdir').click(); return; }
  else if (act === 'sample') { addSample(); return; }
  else if (act === 'figma') state.modal = { link: '' };
  else if (act === 'closeModal') state.modal = null;
  else if (act === 'rm') { removeSource(el.dataset.id); return; }
  else if (act === 'menu') state.menu = !state.menu;
  else if (act === 'csv') download('layout-usage.csv', toCSV(report), 'text/csv');
  else if (act === 'json') download('layout-usage.json', JSON.stringify(report, null, 2), 'application/json');
  else if (act === 'clear') { state.emails = []; state.sources = []; state.sel = null; state.month = null; save(); }
  else if (act === 'theme') {
    const dark = document.documentElement.dataset.theme ? document.documentElement.dataset.theme === 'dark' : matchMedia('(prefers-color-scheme:dark)').matches;
    document.documentElement.dataset.theme = dark ? 'light' : 'dark';
    try { localStorage.setItem('lum:theme', document.documentElement.dataset.theme); } catch {}
    return;
  }
  else if (act === 'month') shiftMonth(Number(el.dataset.d));
  else if (act === 'latest') state.month = null;
  render();
});

function shiftMonth(d) {
  const [y, m] = state.month.split('-').map(Number);
  const t = new Date(Date.UTC(y, m - 1 + d, 1));
  state.month = t.toISOString().slice(0, 7);
}

document.addEventListener('input', (ev) => {
  const k = ev.target.dataset.set;
  if (!k) return;
  state[k] = Number(ev.target.value);
  ev.target.previousElementSibling.querySelector('b').textContent = k === 'threshold' ? `${state[k]}%` : state[k];
});
document.addEventListener('change', (ev) => {
  if (ev.target.dataset.set) { save(); render(); }
  if (ev.target.id === 'pick' || ev.target.id === 'pickdir') { addFiles(ev.target.files); ev.target.value = ''; }
});

document.addEventListener('submit', async (ev) => {
  if (ev.target.id !== 'figmaForm') return;
  ev.preventDefault();
  const data = new FormData(ev.target);
  const link = data.get('link');
  state.modal = { link, busy: true }; render();
  try {
    const n = await addFigma(link, data.get('token'));
    state.modal = null;
    toast(n ? `Metered ${plural(n, 'email')} from Figma.` : 'Those frames are already here.');
  } catch (e) {
    state.modal = { link, error: e.message === 'Failed to fetch' ? 'Could not reach Figma. Check your connection.' : e.message };
  }
  render();
});

document.addEventListener('keydown', (ev) => {
  if (ev.key === 'Escape') {
    if (state.modal) state.modal = null; else if (state.menu) state.menu = false; else if (state.sel) state.sel = null; else return;
    render(); return;
  }
  if (ev.target.matches('input,textarea,select') || ev.metaKey || ev.ctrlKey || ev.altKey || state.modal) return;
  if ((ev.key === 'Enter' || ev.key === ' ') && ev.target.matches('a[data-act]')) { ev.preventDefault(); ev.target.click(); return; }
  const views = { 1: 'meter', 2: 'calendar', 3: 'modules' };
  if (views[ev.key]) { state.view = views[ev.key]; render(); }
  else if (state.view === 'calendar' && state.emails.length && (ev.key === 'j' || ev.key === 'k')) { shiftMonth(ev.key === 'j' ? 1 : -1); render(); }
});

let dragDepth = 0;
const hasFiles = (ev) => ev.dataTransfer && [...ev.dataTransfer.types].includes('Files');
addEventListener('dragenter', (ev) => { if (hasFiles(ev)) { dragDepth++; document.body.classList.add('dragging'); } });
addEventListener('dragleave', () => { if (--dragDepth <= 0) { dragDepth = 0; document.body.classList.remove('dragging'); } });
addEventListener('dragover', (ev) => { if (hasFiles(ev)) ev.preventDefault(); });
addEventListener('drop', async (ev) => {
  if (!hasFiles(ev)) return;
  ev.preventDefault();
  dragDepth = 0; document.body.classList.remove('dragging');
  // Folders arrive as entries; walk them so a dropped folder just works.
  const items = [...(ev.dataTransfer.items || [])].map((i) => (i.webkitGetAsEntry ? i.webkitGetAsEntry() : null)).filter(Boolean);
  if (!items.some((e) => e.isDirectory)) { addFiles(ev.dataTransfer.files); return; }
  const files = [];
  const readAll = (reader) => new Promise((res) => { const all = []; const next = () => reader.readEntries((batch) => { if (!batch.length) res(all); else { all.push(...batch); next(); } }, () => res(all)); next(); });
  const walkEntry = async (entry) => {
    if (entry.isFile) files.push(await new Promise((res, rej) => entry.file(res, rej)));
    else if (entry.isDirectory) for (const child of await readAll(entry.createReader())) await walkEntry(child);
  };
  for (const e of items) await walkEntry(e);
  addFiles(files);
});

load();
render();
if (params.has('demo') && !state.sources.some((s) => s.kind === 'sample')) addSample();
if (params.get('sel')) { state.sel = params.get('sel'); render(); }
