// The app's views as plain functions that return HTML. They read whatever
// was last passed to bind(), so the app and the launch film draw the same UI.
import { typeLabel, typeColor } from '../src/core/index.js';
import { wire } from './wire.js';

export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const PALETTE = ['#2383e2', '#d9730d', '#0f7b6c', '#ad1a72', '#6940a5', '#dfab01', '#0b6e99', '#e03e3e', '#64473a', '#787774'];
export const STATUS = { overused: 'Overused', resting: 'Resting', new: 'New', steady: 'Steady' };
export const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
export const fmtDate = (iso) => { if (!iso) return 'No date'; const [y, m, d] = iso.split('-').map(Number); return `${MONTHS[m - 1].slice(0, 3)} ${d}, ${y}`; };
export const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;

let state, report, colors;
export function bind(s, r, c) { state = s; report = r; colors = c; }
export function layoutColors(r) {
  const c = new Map();
  for (const s of r.sends) if (!c.has(s.layout)) c.set(s.layout, PALETTE[c.size % PALETTE.length]);
  return c;
}

export function sidebar() {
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

export function toolbar(title, sub, extra = '') {
  return `<div class="toolbar"><h1>${title}</h1><span class="sub">${sub}</span><span class="spacer"></span>${extra}
    ${state.emails.length ? '<button class="btn" data-act="menu" aria-haspopup="menu" aria-expanded="' + state.menu + '">Export</button>' : ''}
    <button class="icon-btn" data-act="theme" aria-label="Switch light or dark" title="Light / dark">◐</button>
    ${state.menu ? '<div class="menu" role="menu"><button role="menuitem" data-act="csv">Layouts as CSV</button><button role="menuitem" data-act="json">Full report as JSON</button><button role="menuitem" data-act="clear">Clear everything</button></div>' : ''}
  </div>`;
}

export function emptyView() {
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

export function meterView() {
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

export function panel() {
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

export function calendarView() {
  const [y, m] = state.month.split('-').map(Number);
  const first = new Date(Date.UTC(y, m - 1, 1));
  const start = new Date(first); start.setUTCDate(1 - ((first.getUTCDay() + 6) % 7));
  const byDay = new Map();
  for (const s of report.sends) if (s.date) byDay.set(s.date, [...(byDay.get(s.date) || []), s]);
  const today = state.today || new Date().toISOString().slice(0, 10);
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

export function modulesView() {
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

export function figmaModal() {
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

