// One rulebook for naming a module, shared by the HTML reader and the Figma
// reader. Each reader measures a block and hands the measurements here.
//
// features = {
//   name       layer or class name, if the source has one (Figma layers do)
//   textLen    characters of visible text
//   text       the visible text, lowercased
//   images     how many images
//   bigImage   true when the widest image spans most of the email
//   cols       how many side-by-side columns that hold an image
//   textCols   how many side-by-side columns of any kind
//   buttons    how many buttons
//   links      how many links
//   social     how many links to social networks
//   prices     how many prices in the text
//   heading    true when the block has a headline
//   rule       true when the block is only a line
// }
// ctx = { index, total, seenHero }

export const MODULE_TYPES = {
  header: { label: 'Header', color: '#787774' },
  nav: { label: 'Nav', color: '#9b9a97' },
  hero: { label: 'Hero', color: '#2383e2' },
  'hero-split': { label: 'Split hero', color: '#2383e2' },
  'hero-text': { label: 'Text hero', color: '#2383e2' },
  feature: { label: 'Feature', color: '#0f7b6c' },
  image: { label: 'Image', color: '#6940a5' },
  heading: { label: 'Heading', color: '#37352f' },
  text: { label: 'Text', color: '#a5a39d' },
  grid: { label: 'Product grid', color: '#d9730d' },
  columns: { label: 'Columns', color: '#dfab01' },
  offer: { label: 'Offer', color: '#e03e3e' },
  cta: { label: 'Button', color: '#ad1a72' },
  reviews: { label: 'Reviews', color: '#0b6e99' },
  social: { label: 'Social', color: '#9b9a97' },
  footer: { label: 'Footer', color: '#787774' },
};

export const baseType = (t) => t.replace(/-\d+$/, '');
export const typeLabel = (t) => {
  const b = baseType(t);
  const cols = /-(\d+)$/.exec(t);
  const label = (MODULE_TYPES[b] || { label: b }).label;
  return cols ? `${label} ×${cols[1]}` : label;
};
export const typeColor = (t) => (MODULE_TYPES[baseType(t)] || { color: '#a5a39d' }).color;

const UNSUB = /unsubscribe|manage (your )?preferences|update (your )?preferences|opt out|no longer (wish|want) to receive|darse de baja|cancelar (la |tu )?suscripci[oó]n|d[ée]sinscri|abmelden/;
const REVIEW = /★|⭐|☆|\b(review|reviews|testimonial|testimonials|rated|verified buyer|verified customer|rese[ñn]as?|opiniones)\b/;
const OFFER = /\b(code|c[oó]digo|coupon|cup[oó]n|promo)\b[:\s]+[a-z0-9]{4,}|\b\d{1,2}\s?% off\b|\b\d{1,2}\s?% de descuento\b|free shipping|env[ií]o gratis/;

const NAME_RULES = [
  [/\b(pre-?header|view in browser)\b/, null],
  [/\b(spacer|divider|separator|gap|line)\b/, null],
  [/\b(footer|legal|unsubscribe)\b/, 'footer'],
  [/\b(header|logo|top ?bar|announcement)\b/, 'header'],
  [/\b(nav|menu|navigation)\b/, 'nav'],
  [/\bhero\b/, 'hero'],
  [/\b(review|reviews|testimonial|testimonials|ugc|social proof)\b/, 'reviews'],
  [/\b(product|products|grid|collection|catalog|best ?sellers?|recommend)/, 'grid'],
  [/\b(offer|coupon|discount|promo|code)\b/, 'offer'],
  [/\b(social|follow)\b/, 'social'],
  [/\b(cta|button)\b/, 'cta'],
  [/\b(columns?|cols?|split|2-?up|3-?up)\b/, 'columns'],
  [/\b(feature|benefit|story|image ?(\+|and|&) ?text|text ?(\+|and|&) ?image)\b/, 'feature'],
  [/\b(gallery)\b/, 'columns'],
  [/\b(image|banner|photo|gif)\b/, 'image'],
  [/\b(headline|heading|title)\b/, 'heading'],
  [/\b(text|copy|body|paragraph|letter|note)\b/, 'text'],
];

function fromName(name, f) {
  // Builder suffixes like Emailify's "(Row For Content Columns)" describe the
  // container, not the module, so anything in brackets is ignored.
  const n = String(name || '').toLowerCase().replace(/\([^)]*\)|\[[^\]]*\]/g, ' ').replace(/[_/·|]+/g, ' ');
  if (!n) return undefined;
  for (const [re, type] of NAME_RULES) {
    if (re.test(n)) {
      if (type === 'grid' || type === 'columns') return `${type}-${Math.max(2, f.cols || f.textCols || 2)}`;
      return type;
    }
  }
  return undefined;
}

// Returns a module type, or null when the block is not a module (a spacer,
// a divider line, a hidden preheader).
export function classify(f, ctx = {}) {
  const named = fromName(f.name, f);
  if (named !== undefined) return named;

  const text = f.text || '';
  const textLen = f.textLen ?? text.length;
  const images = f.images || 0;

  if (textLen === 0 && images === 0) return null;
  if (f.rule && textLen === 0) return null;
  if (UNSUB.test(text)) return 'footer';
  if ((f.social || 0) >= 2 && textLen < 80) return 'social';
  if (ctx.index === 0 && images === 0 && textLen < 60 && /view (this email )?(in|on) (your )?browser|ver en (el )?navegador/.test(text)) return null;

  const top = ctx.index !== undefined && ctx.index <= 1;
  if (top && !f.buttons && !f.heading) {
    if ((f.links || 0) >= 3 && textLen < 140 && images <= 1) return ctx.index === 0 && images === 1 ? 'header' : 'nav';
    if (ctx.index === 0 && images === 1 && !f.bigImage && textLen < 60) return 'header';
    if (ctx.index === 0 && images === 0 && textLen > 0 && textLen < 40 && (f.links || 0) <= 1) return 'header';
  }

  if (REVIEW.test(text)) return 'reviews';

  if ((f.cols || 0) >= 2 && images >= 2) {
    return (f.prices || 0) >= 1 || (f.buttons || 0) >= 2 ? `grid-${f.cols}` : `columns-${f.cols}`;
  }

  if (images >= 1) {
    if (textLen < 30 && !f.buttons) return 'image';
    if (!ctx.seenHero && (f.heading || f.buttons) && textLen < 420) {
      if (images === 1 && (f.textCols || 0) >= 2) return 'hero-split';
      if (f.bigImage !== false) return 'hero';
    }
    return 'feature';
  }

  if (OFFER.test(text) && textLen < 220) return 'offer';
  if (!ctx.seenHero && ctx.index !== undefined && ctx.index <= 2 && f.heading && f.buttons && textLen < 260) return 'hero-text';
  if (f.buttons && textLen < 200) return f.heading && textLen > 60 ? 'offer' : 'cta';
  if (f.heading && textLen < 90) return 'heading';
  return 'text';
}

// Tidy a raw list of types into the sequence used for the fingerprint:
// neighbours of the same kind merge, so one long letter split across three
// table rows still reads as one Text module.
export function tidy(types) {
  const out = [];
  for (const t of types) {
    if (!t) continue;
    const prev = out[out.length - 1];
    if (prev === t && (t === 'text' || t === 'heading' || t === 'footer' || t === 'social' || t === 'image' || t === 'header')) continue;
    // Rows of a product grid stacked one under another are one grid.
    if (prev === t && /^(grid|columns)-\d+$/.test(t)) continue;
    // Legal copy under the footer is part of the footer.
    if (prev === 'footer' && (t === 'text' || t === 'social')) continue;
    if (prev === 'heading' && t === 'text') {
      out.pop();
      if (out[out.length - 1] !== 'text') out.push('text');
      continue;
    }
    out.push(t);
  }
  return out;
}
