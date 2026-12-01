// Freshness credits: the model behind the Island.
//
// Every layout gets a small allowance inside a rolling window of recent
// sends (3 uses per 10 emails for a section, 2 for a whole email template).
// Using a layout spends a credit. Credits come back as older emails roll
// out of the window. Sections and whole emails are counted separately.
import { baseType, typeLabel } from './classify.js';
import { fingerprint, layoutName } from './meter.js';

export const CREDIT_DEFAULTS = { window: 10, caps: { sections: 3, emails: 2 } };

// Modules every send shares. They are not layouts you can tire out.
const FURNITURE = new Set(['header', 'nav', 'footer', 'cta', 'social']);
export const isSection = (type) => !FURNITURE.has(baseType(type));

export const FAMILIES = ['Hero', 'Grid', 'Story', 'Proof'];
const FAMILY_OF = { hero: 'Hero', 'hero-split': 'Hero', 'hero-text': 'Hero', image: 'Hero', offer: 'Hero', heading: 'Hero', grid: 'Grid', columns: 'Grid', text: 'Story', feature: 'Story', reviews: 'Proof' };
export const familyOf = (type) => FAMILY_OF[baseType(type)] || 'Story';

// Turn metered emails into the Island's shape, oldest first:
//   { id, name, date, url, secs: [section types], t: template id }
// and the template book: id -> { name, secs }.
export function toLedger(emails) {
  const sorted = emails.map((e, i) => ({ e, i })).sort((a, b) => {
    if (a.e.date && b.e.date) return a.e.date < b.e.date ? -1 : a.e.date > b.e.date ? 1 : a.i - b.i;
    if (a.e.date) return -1;
    if (b.e.date) return 1;
    return a.i - b.i;
  }).map((x) => x.e);
  const templates = {};
  const list = sorted.map((e) => {
    const secs = e.modules.filter(isSection);
    const t = e.t || fingerprint(e.modules);
    if (!templates[t]) templates[t] = { name: layoutName(e.modules), secs: [...secs] };
    return { id: e.id, name: e.name, date: e.date || null, url: e.url || '', secs: e.secs ? [...e.secs] : secs, t, src: e.src };
  });
  return { emails: list, templates };
}

// mode: 'sections' | 'emails'. Returns one entry per layout the library
// knows (used anywhere in the ledger), counted over the last `window` sends.
export function creditStats(ledger, mode, opts = {}) {
  const window = opts.window ?? CREDIT_DEFAULTS.window;
  const cap = (opts.caps && opts.caps[mode]) ?? CREDIT_DEFAULTS.caps[mode];
  const { emails, templates } = ledger;
  const win = emails.slice(-window);
  const offset = emails.length - win.length;

  const keys = [];
  const seen = new Set();
  const add = (k) => { if (!seen.has(k)) { seen.add(k); keys.push(k); } };
  if (mode === 'sections') {
    for (const e of emails) e.secs.forEach(add);
    for (const t of Object.values(templates)) t.secs.forEach(add);
    keys.sort((a, b) => FAMILIES.indexOf(familyOf(a)) - FAMILIES.indexOf(familyOf(b)) || typeLabel(a).localeCompare(typeLabel(b)));
  } else {
    for (const e of emails) add(e.t);
    Object.keys(templates).forEach(add);
  }

  const out = {};
  for (const k of keys) out[k] = { idx: [] };
  win.forEach((e, i) => {
    if (mode === 'sections') e.secs.forEach((s) => out[s] && out[s].idx.push(i));
    else if (out[e.t]) out[e.t].idx.push(i);
  });
  for (const k of keys) {
    const o = out[k];
    o.u = o.idx.length;
    // How many more sends until a credit comes back.
    o.back = o.u >= cap ? o.idx[o.u - cap] + 1 : o.u ? o.idx[0] + 1 : 0;
  }
  const total = keys.length * cap;
  const spent = keys.reduce((s, k) => s + Math.min(out[k].u, cap), 0);
  return { mode, out, keys, cap, window, total, spent, left: total - spent, over: keys.filter((k) => out[k].u > cap), offset };
}

export function creditNote(o, cap, window = CREDIT_DEFAULTS.window) {
  const b = o.back;
  const pl = b > 1 ? 's' : '';
  if (o.u > cap) return `Over by ${o.u - cap} · back under in ${b} email${pl}`;
  if (o.u === 0) return `Fresh · not used in the last ${window}`;
  if (o.u === cap) return `Full · next credit in ${b} email${pl}`;
  return `${cap - o.u} left · next credit in ${b} email${pl}`;
}

// Every use of one layout inside the window: [{ i, j }] (j only for sections).
export function instances(ledger, focus, opts = {}) {
  const window = opts.window ?? CREDIT_DEFAULTS.window;
  const start = ledger.emails.length - window;
  const res = [];
  ledger.emails.forEach((e, i) => {
    if (i < start) return;
    if (focus.m === 'sections') e.secs.forEach((s, j) => { if (s === focus.n) res.push({ i, j }); });
    else if (e.t === focus.n) res.push({ i });
  });
  return res;
}

// Up to three fresher picks: same family and least used first.
export function suggestions(ledger, focus, opts = {}) {
  const s = creditStats(ledger, focus.m, opts);
  let c;
  if (focus.m === 'sections') {
    const g = familyOf(focus.n);
    const byUse = (a, b) => s.out[a].u - s.out[b].u;
    c = s.keys.filter((k) => k !== focus.n && familyOf(k) === g && s.out[k].u < s.cap).sort(byUse);
    // Family full: fall back to the least used layouts elsewhere that still have credits.
    if (c.length < 3) c = c.concat(s.keys.filter((k) => k !== focus.n && familyOf(k) !== g && s.out[k].u < s.cap).sort(byUse));
  } else {
    c = s.keys.filter((k) => k !== focus.n).sort((a, b) => s.out[a].u - s.out[b].u);
  }
  return c.filter((k) => s.out[k].u < s.cap).slice(0, 3);
}

// Swap one use for a fresher pick. Returns what to restore on undo.
export function applySwap(ledger, focus, at, pick) {
  const e = ledger.emails[at.i];
  const before = { t: e.t, secs: [...e.secs] };
  const old = focus.m === 'sections' ? e.secs[at.j] : e.t;
  if (focus.m === 'sections') e.secs[at.j] = pick;
  else { e.t = pick; e.secs = [...ledger.templates[pick].secs]; }
  return { i: at.i, before, old, pick };
}
export function undoSwap(ledger, rec) {
  const e = ledger.emails[rec.i];
  e.t = rec.before.t;
  e.secs = rec.before.secs;
}
