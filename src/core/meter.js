// The meter: turns a list of emails (each a list of modules) into layouts,
// counts, statuses and a suggestion for the next send.
import { typeLabel, baseType } from './classify.js';

// A stable short id for a layout, from its module sequence (FNV-1a).
export function fingerprint(modules) {
  const s = modules.join('>');
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
  return 'L-' + h.toString(16).toUpperCase().padStart(8, '0').slice(0, 4);
}

// A readable name: the middle of the email, without the header and footer
// every send shares.
export function layoutName(modules) {
  const core = modules.filter((m) => !['header', 'nav', 'footer', 'social'].includes(baseType(m)));
  const list = core.length ? core : modules;
  return list.map(typeLabel).join(' · ');
}

export function dateFromName(name) {
  const s = String(name || '');
  let m = /(?<!\d)(20\d{2})[-_. ]?(0[1-9]|1[0-2])[-_. ]?(0[1-9]|[12]\d|3[01])(?!\d)/.exec(s);
  if (!m) {
    const d = /(?<!\d)(0[1-9]|[12]\d|3[01])[-_. ](0[1-9]|1[0-2])[-_. ](20\d{2})(?!\d)/.exec(s);
    if (d) m = [d[0], d[3], d[2], d[1]];
  }
  if (!m) {
    // Six-digit YYMMDD at the start of a name, as many teams name sends: "260106 Jingle Bell Java".
    const y = /^\s*(\d{2})(0[1-9]|1[0-2])(0[1-9]|[12]\d|3[01])(?!\d)/.exec(s) || /\)\s*(\d{2})(0[1-9]|1[0-2])(0[1-9]|[12]\d|3[01])(?!\d)/.exec(s);
    if (y && Number(y[1]) >= 15 && Number(y[1]) <= 40) m = [y[0], '20' + y[1], y[2], y[3]];
  }
  if (!m) return null;
  const iso = `${m[1]}-${m[2]}-${m[3]}`;
  const t = new Date(iso + 'T00:00:00Z');
  return t.getUTCDate() === Number(m[3]) ? iso : null;
}

export const DEFAULTS = { window: 10, threshold: 30 };

// emails: [{ id, name, date (YYYY-MM-DD or null), modules: [...] }]
export function meter(emails, opts = {}) {
  const window = Math.max(2, Math.round(opts.window ?? DEFAULTS.window));
  const threshold = Math.min(100, Math.max(1, opts.threshold ?? DEFAULTS.threshold));

  // Oldest first. Undated emails keep the order they arrived in, after
  // dated ones only if nothing is dated at all.
  const sends = emails
    .map((e, i) => ({ ...e, _i: i, layout: fingerprint(e.modules) }))
    .sort((a, b) => {
      if (a.date && b.date) return a.date < b.date ? -1 : a.date > b.date ? 1 : a._i - b._i;
      if (a.date) return -1;
      if (b.date) return 1;
      return a._i - b._i;
    })
    .map((e, i) => { const { _i, _pos, ...rest } = e; return { ...rest, order: i }; });

  const total = sends.length;
  const recent = sends.slice(-window);
  const win = recent.length;

  const byId = new Map();
  for (const s of sends) {
    let L = byId.get(s.layout);
    if (!L) {
      L = { id: s.layout, name: layoutName(s.modules), modules: s.modules, count: 0, recent: 0, sends: [], firstUsed: null, lastUsed: null, lastOrder: -1 };
      byId.set(s.layout, L);
    }
    L.count++;
    L.sends.push(s.id);
    L.lastOrder = s.order;
    if (s.date) { if (!L.firstUsed) L.firstUsed = s.date; L.lastUsed = s.date; }
  }
  for (const s of recent) byId.get(s.layout).recent++;

  const layouts = [...byId.values()].map((L) => {
    const share = total ? (L.count / total) * 100 : 0;
    const recentShare = win ? (L.recent / win) * 100 : 0;
    const sendsSince = total - 1 - L.lastOrder;
    let status = 'steady';
    if (L.recent >= 2 && recentShare >= threshold) status = 'overused';
    else if (L.recent === 0 && total > win) status = 'resting';
    else if (L.count === 1 && L.recent === 1 && total > 1) status = 'new';
    return { ...L, share, recentShare, sendsSince, status };
  }).sort((a, b) => b.recent - a.recent || b.count - a.count || a.id.localeCompare(b.id));

  // Variety: of the last N sends, how many used a layout the others did not.
  const uniqueRecent = new Set(recent.map((s) => s.layout)).size;
  const variety = win ? Math.round((uniqueRecent / win) * 100) : 0;

  // Back-to-back repeats, newest first.
  let streak = 0;
  for (let i = sends.length - 1; i > 0 && sends[i].layout === sends[i - 1].layout; i--) streak++;
  let repeats = 0;
  for (let i = 1; i < recent.length; i++) if (recent[i].layout === recent[i - 1].layout) repeats++;

  // Module usage across every send and across the recent window.
  const mods = new Map();
  const bump = (list, key) => {
    for (const s of list) for (const t of new Set(s.modules.map(baseType))) {
      const m = mods.get(t) || { type: t, count: 0, recent: 0 };
      m[key]++;
      mods.set(t, m);
    }
  };
  bump(sends, 'count');
  bump(recent, 'recent');
  const modules = [...mods.values()].map((m) => ({ ...m, share: total ? (m.count / total) * 100 : 0, recentShare: win ? (m.recent / win) * 100 : 0 }))
    .sort((a, b) => b.count - a.count || a.type.localeCompare(b.type));

  // Next send: layouts you already own that have rested the longest.
  const next = layouts.filter((L) => L.status !== 'overused' && L.sendsSince >= Math.min(3, Math.max(1, total - 1)))
    .sort((a, b) => b.sendsSince - a.sendsSince || b.count - a.count).slice(0, 3)
    .map((L) => ({ id: L.id, name: L.name, modules: L.modules, sendsSince: L.sendsSince, lastUsed: L.lastUsed }));

  const overused = layouts.filter((L) => L.status === 'overused');
  return {
    window: win, windowSetting: window, threshold, total,
    variety, uniqueRecent, streak: streak ? streak + 1 : 0, repeats,
    layouts, modules, sends, next,
    summary: {
      layouts: layouts.length,
      overused: overused.length,
      resting: layouts.filter((L) => L.status === 'resting').length,
      top: layouts[0] ? { id: layouts[0].id, name: layouts[0].name, recent: layouts[0].recent, recentShare: layouts[0].recentShare } : null,
    },
  };
}

export function toCSV(report) {
  const esc = (v) => { const s = String(v ?? ''); return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
  const rows = [['layout', 'name', 'status', 'sends', 'share_pct', `last_${report.window}_sends`, 'recent_share_pct', 'last_used', 'sends_since', 'modules']];
  for (const L of report.layouts) rows.push([L.id, L.name, L.status, L.count, L.share.toFixed(1), L.recent, L.recentShare.toFixed(1), L.lastUsed || '', L.sendsSince, L.modules.join(' > ')]);
  return rows.map((r) => r.map(esc).join(',')).join('\n') + '\n';
}
