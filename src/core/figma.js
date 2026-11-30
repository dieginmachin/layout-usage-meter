// Reads a Figma file (the JSON the Figma REST API returns) and finds the
// emails in it. An email is a tall frame about as wide as an email. Its
// top-level layers are the modules. Layer names win ("Header", "Hero",
// "Product grid", "Reviews", "Footer"); unnamed layers are measured.
import { classify, tidy } from './classify.js';
import { dateFromName } from './meter.js';

const FRAME = new Set(['FRAME', 'COMPONENT', 'INSTANCE', 'GROUP']);
const box = (n) => n.absoluteBoundingBox || n.absoluteRenderBounds || null;

export function parseFigmaUrl(input) {
  const s = String(input || '').trim();
  const m = /figma\.com\/(?:file|design|proto)\/([A-Za-z0-9]+)(?:\/branch\/([A-Za-z0-9]+))?/.exec(s);
  if (m) return m[2] || m[1];
  return /^[A-Za-z0-9]{15,}$/.test(s) ? s : null;
}

function looksLikeEmail(n) {
  const b = box(n);
  if (!FRAME.has(n.type) || !b) return false;
  return b.width >= 320 && b.width <= 900 && b.height >= b.width * 1.1 && (n.children || []).length > 0;
}

function descendants(n, out = []) {
  for (const c of n.children || []) { if (c.visible !== false) { out.push(c); descendants(c, out); } }
  return out;
}

const hasImageFill = (n) => (n.fills || []).some((f) => f.type === 'IMAGE' && f.visible !== false);

function measureLayer(layer, emailWidth) {
  const all = [layer, ...descendants(layer)];
  const texts = all.filter((n) => n.type === 'TEXT');
  const text = texts.map((t) => t.characters || t.name || '').join(' ').replace(/\s+/g, ' ').trim();
  const images = all.filter(hasImageFill);
  const widest = Math.max(0, ...images.map((n) => (box(n) || {}).width || 0));
  const b = box(layer) || { height: 0, width: emailWidth };

  // Columns: direct children that sit side by side.
  let cols = 0;
  let textCols = 0;
  const scan = (n) => {
    const kids = (n.children || []).filter((c) => c.visible !== false && box(c));
    if (kids.length >= 2) {
      const ys = kids.map((k) => box(k).y);
      const sameRow = Math.max(...ys) - Math.min(...ys) < 8;
      const xs = new Set(kids.map((k) => Math.round(box(k).x)));
      if (sameRow && xs.size === kids.length) {
        textCols = Math.max(textCols, kids.length);
        const withImg = kids.filter((k) => hasImageFill(k) || descendants(k).some(hasImageFill));
        if (withImg.length >= 2) cols = Math.max(cols, withImg.length);
      }
    }
    if (kids.length === 1) scan(kids[0]);
  };
  scan(layer);

  const buttons = all.filter((n) => /\b(button|btn|cta)\b/i.test(n.name || '')).length;
  const maxFont = Math.max(0, ...texts.map((t) => (t.style && t.style.fontSize) || 0));
  return {
    name: layer.name,
    textLen: text.length,
    text: text.toLowerCase(),
    images: images.length,
    bigImage: images.length ? widest >= emailWidth * 0.6 : false,
    cols: Math.min(cols, 6), textCols: Math.min(textCols, 6),
    buttons,
    links: 0,
    social: 0,
    prices: (text.match(/(?:[$€£])\s?\d[\d.,]*/g) || []).length,
    heading: maxFont >= 24,
    rule: (layer.type === 'LINE' || layer.type === 'RECTANGLE') && b.height <= 4,
  };
}

function modulesOf(frame) {
  const fb = box(frame);
  let layers = (frame.children || []).filter((c) => c.visible !== false && box(c));
  // A single wrapper layer ("Body", "Container") is opened.
  let guard = 0;
  while (layers.length === 1 && (layers[0].children || []).length > 1 && guard++ < 5) {
    layers = layers[0].children.filter((c) => c.visible !== false && box(c));
  }
  layers.sort((a, b) => box(a).y - box(b).y || box(a).x - box(b).x);
  const raw = [];
  let seenHero = false;
  let index = 0;
  for (const layer of layers) {
    const f = measureLayer(layer, fb.width);
    const type = classify(f, { index, total: layers.length, seenHero });
    if (!type) continue;
    if (type.startsWith('hero')) seenHero = true;
    raw.push(type);
    index++;
  }
  // Named layers skip the measuring, so infer the hero from the order: a
  // first big image followed by a heading, copy or button is the hero.
  const first = raw.findIndex((t) => !['header', 'nav', 'offer'].includes(t));
  if (first >= 0 && raw[first] === 'image' && ['heading', 'text', 'cta'].includes(raw[first + 1]) && !raw.some((t) => t.startsWith('hero'))) raw[first] = 'hero';
  return tidy(raw);
}

// file: the JSON from GET /v1/files/:key. Returns emails in canvas order.
export function readFigmaFile(file, { fileKey = '' } = {}) {
  const emails = [];
  const visit = (node, trail) => {
    for (const child of node.children || []) {
      if (child.visible === false) continue;
      if (looksLikeEmail(child)) {
        const b = box(child);
        emails.push({
          id: `figma:${fileKey}:${child.id}`,
          name: child.name,
          source: 'figma',
          group: trail.join(' / '),
          date: dateFromName(child.name) || dateFromName(trail.join(' ')),
          modules: modulesOf(child),
          url: fileKey ? `https://www.figma.com/design/${fileKey}?node-id=${encodeURIComponent(child.id.replace(':', '-'))}` : '',
          _pos: [b.y, b.x],
        });
      } else if (child.type === 'SECTION' || child.type === 'CANVAS' || (FRAME.has(child.type) && (child.children || []).some(looksLikeEmail))) {
        visit(child, [...trail, child.name]);
      }
    }
  };
  visit(file.document || file, []);
  return emails.filter((e) => e.modules.length > 0);
}

// Fetch a file straight from Figma. Works in the browser (Figma allows it)
// and in Node 18+. The token goes to api.figma.com and nowhere else.
export async function fetchFigmaFile(fileKey, token, { depth = 6, fetchImpl = globalThis.fetch } = {}) {
  const res = await fetchImpl(`https://api.figma.com/v1/files/${encodeURIComponent(fileKey)}?depth=${depth}`, {
    headers: { 'X-Figma-Token': token },
  });
  if (!res.ok) {
    const hint = res.status === 403 ? 'Figma refused the token. Check it has the "File content: read" scope and can open this file.'
      : res.status === 404 ? 'Figma could not find that file. Check the link.'
      : res.status === 429 ? 'Figma is rate limiting this token. Wait a minute and try again.'
      : `Figma answered ${res.status}.`;
    throw new Error(hint);
  }
  return res.json();
}
