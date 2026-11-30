// Reads one HTML email and returns its modules, top to bottom.
import { parseHTML, isEl, isHidden, findAll, find, textOf, styleOf, walk } from './html.js';
import { classify, tidy } from './classify.js';

const SOCIAL = /(facebook|instagram|twitter|x|tiktok|youtube|linkedin|pinterest|threads|wa)\.(com|me|net)\b|\/\/(t\.co|youtu\.be)\b/;
const PRICE = /(?:[$€£]|mxn|usd)\s?\d[\d.,]*|\d[\d.,]*\s?(?:[$€£]|mxn|usd)\b/gi;

const px = (v) => { const n = parseFloat(v); return Number.isFinite(n) ? n : null; };

function imgWidth(img) {
  const st = styleOf(img);
  return px(img.attrs.width) ?? px(st.width) ?? px(st['max-width']);
}

// Tracking pixels and tiny spacers are not content.
function realImages(node) {
  const all = findAll(node, (x) => x.tag === 'img');
  if (node.tag === 'img') all.push(node);
  return all.filter((img) => {
    let p = img.parent;
    while (p && p !== node.parent) { if (isHidden(p)) return false; p = p.parent; }
    if (isHidden(img)) return false;
    const w = imgWidth(img);
    const h = px(img.attrs.height) ?? px(styleOf(img).height);
    return !((w !== null && w <= 3) || (h !== null && h <= 3));
  });
}

function weight(node) {
  if (!isEl(node)) return (node.text || '').trim().length;
  if (isHidden(node)) return 0;
  return textOf(node).length + realImages(node).length * 200 + (node.tag === 'hr' ? 1 : 0);
}

function meaningfulKids(node) {
  const out = [];
  for (const c of node.children || []) {
    if (isEl(c)) { if (weight(c) > 0) out.push(c); }
    else if ((c.text || '').trim()) out.push({ tag: '#text', attrs: {}, children: [c], parent: node });
  }
  return out;
}

const TEXT_BLOCK = new Set(['p', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'ul', 'ol', 'blockquote', 'center']);
const INLINE = new Set(['a', 'span', 'b', 'i', 'em', 'strong', 'font', 'img', 'br', 'u', 'small', 'sup', 'sub', '#text']);

// Emails nest tables inside tables. Walk down through the wrappers until a
// node has several stacked children: those are the rows of the email.
export function splitRows(node, depth = 0) {
  if (depth > 40) return [node];
  const kids = meaningfulKids(node);
  if (kids.length === 0) return [node];
  if (kids.length === 1) return isEl(kids[0]) && kids[0].tag !== '#text' ? splitRows(kids[0], depth + 1) : [node];

  // Cells side by side are columns of one row, not rows.
  if (node.tag === 'tr') return [node];
  // A run of inline things (text, links, images in a paragraph) is one row.
  if (kids.every((k) => INLINE.has(k.tag))) return [node];
  // A cell holding only a headline, paragraphs and lists is one block of copy.
  const simple = (k) => INLINE.has(k.tag) || (TEXT_BLOCK.has(k.tag) && !find(k, (x) => x.tag === 'table' || x.tag === 'img'));
  if (kids.every(simple)) return [node];
  if (node.tag === 'p' || /^h[1-6]$/.test(node.tag) || node.tag === 'a' || node.tag === 'ul' || node.tag === 'ol') return [node];

  // One child that holds nearly everything is another wrapper: open it and
  // keep the small neighbours (a top bar, a legal line) as their own rows.
  const weights = kids.map(weight);
  const total = weights.reduce((a, b) => a + b, 0);
  const maxI = weights.indexOf(Math.max(...weights));
  if (kids.length <= 4 && weights[maxI] >= total * 0.8) {
    const inner = splitRows(kids[maxI], depth + 1);
    if (inner.length >= 2) return [...kids.slice(0, maxI), ...inner, ...kids.slice(maxI + 1)];
  }
  return kids;
}

function isButton(a) {
  const cls = (a.attrs.class || '').toLowerCase();
  if (/\b(btn|button|cta)\b/.test(cls)) return true;
  if (a.attrs.role === 'button') return true;
  const st = styleOf(a);
  const bg = st['background-color'] || st.background;
  if (bg && !/transparent|none|#fff(fff)?\b|white/.test(bg) && (st.padding || st.display === 'inline-block' || st.display === 'block')) return true;
  // The classic "bulletproof" button: a coloured table cell holding one link.
  let p = a.parent;
  for (let hop = 0; p && hop < 2; hop++, p = p.parent) {
    if ((p.tag === 'td' || p.tag === 'th') && (p.attrs.bgcolor || styleOf(p)['background-color'] || styleOf(p).background)) {
      const bgc = (p.attrs.bgcolor || styleOf(p)['background-color'] || styleOf(p).background || '').toLowerCase();
      if (/transparent|none|#fff(fff)?\b|white/.test(bgc)) return false;
      const t = textOf(p);
      if (t.length > 0 && t.length <= 40 && t === textOf(a)) return true;
    }
  }
  return false;
}

function columnsOf(node) {
  let cols = 0;
  let textCols = 0;
  const consider = (cells) => {
    const withContent = cells.filter((c) => weight(c) > 0);
    if (withContent.length < 2) return;
    const withImg = withContent.filter((c) => realImages(c).length > 0);
    textCols = Math.max(textCols, withContent.length);
    if (withImg.length >= 2) cols = Math.max(cols, withImg.length);
  };
  const check = (el) => {
    if (el.tag === 'tr') consider(el.children.filter((c) => isEl(c) && (c.tag === 'td' || c.tag === 'th')));
    else if (el.tag === 'div' || el.tag === 'td') {
      const divs = el.children.filter((c) => isEl(c) && (c.tag === 'div' || c.tag === 'table') &&
        (/\b(col|column|mj-column|stack-column)/.test((c.attrs.class || '').toLowerCase()) || /inline-block/.test(c.attrs.style || '') || c.attrs.align === 'left'));
      if (divs.length >= 2) consider(divs);
    }
  };
  check(node);
  walk(node, (x) => { if (isEl(x) && x !== node) check(x); });
  return { cols: Math.min(cols, 6), textCols: Math.min(textCols, 6) };
}

export function measure(row, emailWidth = 600) {
  const text = textOf(row);
  const imgs = realImages(row);
  const links = findAll(row, (x) => x.tag === 'a' && x.attrs.href !== undefined);
  if (row.tag === 'a') links.push(row);
  const widths = imgs.map(imgWidth);
  const known = widths.filter((w) => w !== null);
  const widest = known.length ? Math.max(...known) : null;
  const heading = !!find(row, (x) => /^h[1-3]$/.test(x.tag) || (px(styleOf(x)['font-size']) || 0) >= 24) || /^h[1-3]$/.test(row.tag);
  const { cols, textCols } = columnsOf(row);
  const onlyRule = row.tag === 'hr' || (!!find(row, (x) => x.tag === 'hr') && text.length === 0 && imgs.length === 0);
  return {
    textLen: text.length,
    text: text.toLowerCase(),
    images: imgs.length,
    bigImage: widest === null ? (imgs.length ? undefined : false) : widest >= emailWidth * 0.6,
    cols, textCols,
    buttons: links.filter(isButton).length,
    links: links.length,
    social: links.filter((a) => SOCIAL.test(a.attrs.href || '')).length,
    prices: (text.match(PRICE) || []).length,
    heading,
    rule: onlyRule,
  };
}

function guessWidth(root) {
  const widths = [];
  walk(root, (x) => {
    if (!isEl(x) || x.tag !== 'table') return;
    const w = px(x.attrs.width) ?? px(styleOf(x)['max-width']) ?? px(styleOf(x).width);
    if (w && w >= 320 && w <= 900 && !/%/.test(x.attrs.width || '')) widths.push(w);
  });
  return widths.length ? Math.max(...widths) : 600;
}

export function readEmail(html) {
  const root = parseHTML(String(html));
  const body = find(root, (x) => x.tag === 'body') || root;
  const titleEl = find(root, (x) => x.tag === 'title');
  const width = guessWidth(body);
  const rows = splitRows(body);
  const raw = [];
  let seenHero = false;
  let index = 0;
  for (const row of rows) {
    const f = measure(row, width);
    const type = classify(f, { index, total: rows.length, seenHero });
    if (!type) continue;
    if (type.startsWith('hero')) seenHero = true;
    raw.push(type);
    index++;
  }
  return { title: titleEl ? titleEl.children.map((c) => c.text || '').join('').replace(/\s+/g, ' ').trim() : '', modules: tidy(raw), rows: rows.length, width };
}
