// Layout Usage Meter: the app. Everything happens in this tab. Files are
// read with FileReader, Figma is called straight from the browser, and the
// only thing kept is the list of modules per email, in localStorage.
import { emailFromHTML, meter, toCSV, readFigmaFile, fetchFigmaFile, parseFigmaUrl, DEFAULTS } from '../src/core/index.js';
import { bind, layoutColors, plural, sidebar, emptyView, meterView, panel, calendarView, modulesView, figmaModal } from './views.js';

const $ = (s, el = document) => el.querySelector(s);
const KEY = 'lum:v1';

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
  colors = layoutColors(report);
  if (state.sel && !report.layouts.some((L) => L.id === state.sel)) state.sel = null;
  if (!state.month) {
    const last = [...report.sends].reverse().find((s) => s.date);
    state.month = (last ? last.date : new Date().toISOString()).slice(0, 7);
  }
  bind(state, report, colors);
}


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
