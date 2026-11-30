// A small, forgiving HTML parser. Zero dependencies, so the same code reads
// emails in the browser and in Node. It builds a plain tree:
//   element: { tag, attrs, children, parent }
//   text:    { text, parent }

const VOID = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'source', 'track', 'wbr']);
const RAW = new Set(['script', 'style', 'title', 'textarea']);
// Opening one of these closes an open sibling of the listed kinds first.
const AUTO_CLOSE = {
  td: ['td', 'th'], th: ['td', 'th'], tr: ['tr', 'td', 'th'],
  li: ['li'], p: ['p'], option: ['option'],
  tbody: ['tbody', 'thead', 'tfoot', 'tr', 'td', 'th'],
};
const SCOPE_STOP = new Set(['table', 'ul', 'ol', 'select', 'div', 'body', 'html']);

const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', zwnj: '', zwj: '', copy: '©', reg: '®', trade: '™', mdash: '—', ndash: '–', hellip: '…', rsquo: '’', lsquo: '‘', rdquo: '”', ldquo: '“', bull: '•', middot: '·', starf: '★', star: '☆' };

export function decodeEntities(s) {
  return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e) => {
    if (e[0] === '#') {
      const code = e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      return Number.isFinite(code) && code > 0 && code < 0x10ffff ? String.fromCodePoint(code) : '';
    }
    const v = ENTITIES[e.toLowerCase()];
    return v === undefined ? m : v;
  });
}

function parseAttrs(src) {
  const attrs = {};
  const re = /([^\s"'<>\/=]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g;
  let m;
  while ((m = re.exec(src))) {
    const name = m[1].toLowerCase();
    if (!(name in attrs)) attrs[name] = decodeEntities(m[2] ?? m[3] ?? m[4] ?? '');
  }
  return attrs;
}

export function parseHTML(html) {
  const root = { tag: '#root', attrs: {}, children: [], parent: null };
  let cur = root;
  let i = 0;
  const n = html.length;

  const addText = (t) => {
    if (!t) return;
    cur.children.push({ text: decodeEntities(t), parent: cur });
  };

  while (i < n) {
    const lt = html.indexOf('<', i);
    if (lt === -1) { addText(html.slice(i)); break; }
    if (lt > i) addText(html.slice(i, lt));

    if (html.startsWith('<!--', lt)) {
      const end = html.indexOf('-->', lt + 4);
      i = end === -1 ? n : end + 3;
      continue;
    }
    if (html[lt + 1] === '!' || html[lt + 1] === '?') {
      const end = html.indexOf('>', lt);
      i = end === -1 ? n : end + 1;
      continue;
    }

    const m = /^<(\/?)([a-zA-Z][a-zA-Z0-9:-]*)/.exec(html.slice(lt, lt + 80));
    if (!m) { addText('<'); i = lt + 1; continue; }

    // Find the end of the tag, skipping quoted attribute values.
    let j = lt + m[0].length;
    let quote = null;
    while (j < n) {
      const c = html[j];
      if (quote) { if (c === quote) quote = null; }
      else if (c === '"' || c === "'") quote = c;
      else if (c === '>') break;
      j++;
    }
    const tag = m[2].toLowerCase();
    const inner = html.slice(lt + m[0].length, j);
    i = j + 1;

    if (m[1]) {
      // Closing tag: pop to the nearest matching open element, if any.
      let p = cur;
      while (p && p !== root && p.tag !== tag) p = p.parent;
      if (p && p !== root) cur = p.parent;
      continue;
    }

    const closes = AUTO_CLOSE[tag];
    if (closes) {
      let p = cur;
      while (p && p !== root && !SCOPE_STOP.has(p.tag)) {
        if (closes.includes(p.tag)) { cur = p.parent; p = cur; continue; }
        p = p.parent;
      }
    }

    const el = { tag, attrs: parseAttrs(inner.replace(/\/\s*$/, '')), children: [], parent: cur };
    cur.children.push(el);

    if (VOID.has(tag) || /\/\s*$/.test(inner)) continue;

    if (RAW.has(tag)) {
      const close = html.toLowerCase().indexOf('</' + tag, i);
      const end = close === -1 ? n : close;
      if (tag === 'title' || tag === 'textarea') el.children.push({ text: decodeEntities(html.slice(i, end)), parent: el });
      const gt = html.indexOf('>', end);
      i = close === -1 || gt === -1 ? n : gt + 1;
      continue;
    }
    cur = el;
  }
  return root;
}

export const isEl = (node) => node && typeof node.tag === 'string';

export function walk(node, fn) {
  if (fn(node) === false) return;
  if (node.children) for (const c of node.children) walk(c, fn);
}

export function findAll(node, pred) {
  const out = [];
  walk(node, (x) => { if (isEl(x) && x !== node && pred(x)) out.push(x); });
  return out;
}

export function find(node, pred) {
  let hit = null;
  walk(node, (x) => {
    if (hit) return false;
    if (isEl(x) && x !== node && pred(x)) { hit = x; return false; }
  });
  return hit;
}

export function styleOf(el) {
  const out = {};
  const s = el.attrs && el.attrs.style;
  if (!s) return out;
  for (const part of s.split(';')) {
    const k = part.indexOf(':');
    if (k > 0) out[part.slice(0, k).trim().toLowerCase()] = part.slice(k + 1).trim().toLowerCase();
  }
  return out;
}

// Hidden preheaders and tracking pixels should not count as content.
export function isHidden(el) {
  if (!isEl(el)) return false;
  if (el.tag === 'head' || el.tag === 'script' || el.tag === 'style' || el.tag === 'title' || el.tag === 'meta' || el.tag === 'link') return true;
  if ('hidden' in el.attrs) return true;
  const st = styleOf(el);
  if (st.display === 'none' || st.visibility === 'hidden') return true;
  if (st['max-height'] && parseFloat(st['max-height']) === 0) return true;
  if (st['font-size'] && parseFloat(st['font-size']) === 0 && st['line-height'] && parseFloat(st['line-height']) === 0) return true;
  return false;
}

export function textOf(node) {
  let out = '';
  walk(node, (x) => {
    if (isEl(x)) {
      if (isHidden(x)) return false;
      if (x.tag === 'br' || x.tag === 'td' || x.tag === 'p' || x.tag === 'div' || x.tag === 'tr' || x.tag === 'li') out += ' ';
    } else if (x.text) out += x.text;
  });
  return out.replace(/[\s ​‌‍﻿͏]+/g, ' ').trim();
}
