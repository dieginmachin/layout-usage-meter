#!/usr/bin/env node
// Builds the sample library in samples/: 28 emails for a made-up coffee
// brand, written the way real emails are (nested tables, inline styles).
// The brand, products, prices and reviews are invented for the demo.
import { writeFileSync, mkdirSync, rmSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const out = join(dirname(fileURLToPath(import.meta.url)), '..', 'samples');
mkdirSync(out, { recursive: true });
for (const f of readdirSync(out)) if (/\.(html|json)$/.test(f)) rmSync(join(out, f));

const INK = '#2b2118', CREAM = '#f6efe4', CLAY = '#b4552d', MOSS = '#55624a', SAND = '#e6d8c3';
const img = (w, h, fill, label = '') =>
  `<img src="data:image/svg+xml;utf8,${encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' width='${w}' height='${h}'><rect width='100%' height='100%' fill='${fill}'/></svg>`)}" width="${w}" height="${h}" alt="${label}" style="display:block;border:0;width:100%;max-width:${w}px;height:auto">`;

const row = (inner, bg = '#ffffff', pad = '32px 40px') =>
  `<table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0" style="width:600px;background:${bg}"><tr><td style="padding:${pad};font-family:Georgia,serif;color:${INK}">${inner}</td></tr></table>`;

const button = (label, href = 'https://example.com/shop') =>
  `<table role="presentation" cellpadding="0" cellspacing="0" border="0" align="center"><tr><td bgcolor="${CLAY}" style="border-radius:4px"><a href="${href}" style="display:inline-block;padding:14px 28px;font-family:Arial,sans-serif;font-size:15px;color:#ffffff;text-decoration:none;font-weight:bold">${label}</a></td></tr></table>`;

const M = {
  header: () => row(`<a href="https://example.com">${img(140, 36, INK, 'Northfield Coffee')}</a>`, CREAM, '20px 40px'),
  hero: (c) => `<table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0" style="width:600px;background:#fff"><tr><td>${img(600, 340, c.color || MOSS, c.h)}</td></tr><tr><td style="padding:28px 40px 32px;font-family:Georgia,serif;color:${INK};text-align:center"><h1 style="margin:0 0 10px;font-size:32px;line-height:1.15">${c.h}</h1><p style="margin:0 0 22px;font-size:16px;line-height:1.5">${c.sub}</p>${button(c.cta || 'Shop the roast')}</td></tr></table>`,
  heroSplit: (c) => `<table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0" style="width:600px;background:#fff"><tr><td width="290" valign="middle">${img(290, 320, c.color || MOSS, c.h)}</td><td width="310" valign="middle" style="padding:24px 28px;font-family:Georgia,serif;color:${INK}"><h1 style="margin:0 0 10px;font-size:28px;line-height:1.15">${c.h}</h1><p style="margin:0 0 18px;font-size:15px;line-height:1.5">${c.sub}</p>${button(c.cta || 'Read more').replace(' align="center"', '')}</td></tr></table>`,
  text: (c) => row(c.paras.map((p) => `<p style="margin:0 0 16px;font-size:16px;line-height:1.6">${p}</p>`).join(''), '#ffffff', '8px 40px 16px'),
  cta: (c) => row(button(c.cta || 'Order by Friday'), '#ffffff', '8px 40px 36px'),
  grid: (c, n) => `<table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0" style="width:600px;background:#fff"><tr>${c.products.slice(0, n).map((p) =>
    `<td width="${Math.floor(600 / n)}" valign="top" style="padding:12px 10px 28px;font-family:Arial,sans-serif;color:${INK};text-align:center">${img(Math.floor(520 / n), Math.floor(520 / n), SAND, p[0])}<p style="margin:12px 0 2px;font-size:15px;font-weight:bold">${p[0]}</p><p style="margin:0 0 10px;font-size:14px">$${p[1]}</p><a href="https://example.com/p" style="font-size:14px;color:${CLAY}">Add to bag</a></td>`).join('')}</tr></table>`,
  columns: (c) => `<table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0" style="width:600px;background:${CREAM}"><tr>${c.steps.map((s) =>
    `<td width="200" valign="top" style="padding:24px 14px;font-family:Arial,sans-serif;color:${INK};text-align:center">${img(120, 120, MOSS, s[0])}<p style="margin:12px 0 4px;font-size:15px;font-weight:bold">${s[0]}</p><p style="margin:0;font-size:13px;line-height:1.45">${s[1]}</p></td>`).join('')}</tr></table>`,
  feature: (c, flip) => {
    const pic = `<td width="280" valign="middle">${img(280, 240, flip ? SAND : MOSS, c.h)}</td>`;
    const copy = `<td width="320" valign="middle" style="padding:20px 28px;font-family:Georgia,serif;color:${INK}"><h2 style="margin:0 0 8px;font-size:22px">${c.h}</h2><p style="margin:0;font-size:15px;line-height:1.5">${c.body}</p></td>`;
    return `<table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0" style="width:600px;background:#fff"><tr>${flip ? copy + pic : pic + copy}</tr></table>`;
  },
  reviews: (c) => row(`<p style="margin:0 0 6px;font-size:20px;color:${CLAY};text-align:center">★★★★★</p><p style="margin:0 0 8px;font-size:17px;line-height:1.5;text-align:center;font-style:italic">“${c.quote}”</p><p style="margin:0;font-size:13px;text-align:center;font-family:Arial,sans-serif">${c.who}, verified buyer</p>`, CREAM),
  offer: (c) => row(`<p style="margin:0;font-family:Arial,sans-serif;font-size:14px;letter-spacing:.04em;text-align:center;color:#fff">${c.line} Code: <b>${c.code}</b></p>`, CLAY, '12px 40px'),
  image: (c) => `<table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0" style="width:600px"><tr><td>${img(600, 260, c.color || SAND, c.alt)}</td></tr></table>`,
  social: () => row(`<p style="margin:0;text-align:center"><a href="https://instagram.com/northfield">${img(24, 24, INK, 'Instagram')}</a> &nbsp; <a href="https://tiktok.com/@northfield">${img(24, 24, INK, 'TikTok')}</a> &nbsp; <a href="https://youtube.com/northfield">${img(24, 24, INK, 'YouTube')}</a></p>`.replace(/width:100%;/g, 'display:inline-block;'), CREAM, '18px 40px'),
  footer: () => row(`<p style="margin:0 0 6px;font-family:Arial,sans-serif;font-size:12px;line-height:1.5;color:#7a6f63;text-align:center">Northfield Coffee Roasters · 14 Mill Lane · Sample City</p><p style="margin:0;font-family:Arial,sans-serif;font-size:12px;color:#7a6f63;text-align:center"><a href="https://example.com/u" style="color:#7a6f63">Unsubscribe</a> · <a href="https://example.com/p" style="color:#7a6f63">Manage preferences</a></p>`, CREAM, '24px 40px'),
};

const PRODUCTS = [['Morning Field', 18], ['Dark Barn', 19], ['Decaf Meadow', 18], ['Orchard Espresso', 21], ['Cold Brew Kit', 34], ['Pour-over Set', 42]];
const STEPS = [['Pick a roast', 'Light, medium or dark. Change it any time.'], ['We roast Monday', 'Small batches, roasted the week they ship.'], ['At your door', 'Fresh in two to four days.']];
const QUOTES = [['Best decaf I have had at home.', 'Marta R.'], ['My whole office switched.', 'Jon P.'], ['The cold brew kit paid for itself in a week.', 'Ines L.']];

const LAYOUTS = {
  A: ['header', 'hero', 'grid-3', 'cta', 'footer'],
  B: ['header', 'hero-split', 'text', 'cta', 'footer'],
  C: ['header', 'text', 'cta', 'footer'],
  D: ['header', 'hero', 'feature', 'feature', 'reviews', 'footer'],
  E: ['header', 'offer', 'hero', 'grid-2', 'footer'],
  F: ['header', 'hero', 'columns-3', 'reviews', 'cta', 'footer'],
  G: ['header', 'image', 'text', 'grid-2', 'social', 'footer'],
  H: ['header', 'hero-split', 'reviews', 'grid-3', 'footer'],
};

// date, layout, subject, headline, subhead
const SENDS = [
  ['2026-06-02', 'G', 'Summer menu is here', 'Three roasts for warm mornings', 'Lighter, brighter, made for ice.'],
  ['2026-06-09', 'H', 'What 2,000 mornings taste like', 'The roast people reorder', 'Morning Field is back in stock.'],
  ['2026-06-16', 'F', 'How the subscription works', 'Coffee that shows up on time', 'Pick once. We handle the rest.'],
  ['2026-06-23', 'C', 'A note from the roastery', '', ''],
  ['2026-06-30', 'D', 'Meet the farm behind Dark Barn', 'Grown at 1,800 metres', 'Two families, one hillside.'],
  ['2026-07-07', 'G', 'Cold brew season', 'Brew tonight, pour tomorrow', 'The kit does the waiting for you.'],
  ['2026-07-14', 'B', 'Why we roast on Mondays', 'Fresh is a schedule', 'Every bag ships the week it is roasted.'],
  ['2026-07-21', 'E', 'Four days: 15% off', 'The midsummer sale', 'Every bag, every size.'],
  ['2026-07-28', 'H', 'The reviews are in', 'Decaf that tastes like coffee', 'Swiss water process, nothing else.'],
  ['2026-08-04', 'F', 'Three steps to better mornings', 'Start a subscription', 'Skip, pause or cancel in one tap.'],
  ['2026-08-11', 'D', 'Inside the roastery', 'Small batches, on purpose', 'Twelve kilos at a time.'],
  ['2026-08-18', 'C', 'We got something wrong', '', ''],
  ['2026-08-25', 'G', 'Back to routine', 'A calmer first cup', 'New pour-over set, same beans.'],
  ['2026-09-01', 'B', 'September at the roastery', 'Harvest notes', 'What is landing this month.'],
  ['2026-09-08', 'E', 'Free shipping this week', 'Stock the shelf', 'No minimum through Sunday.'],
  ['2026-09-15', 'F', 'Gift a subscription', 'Three months of good mornings', 'They pick the roast. You get the credit.'],
  ['2026-09-22', 'D', 'Orchard Espresso is here', 'Built for milk', 'Chocolate, cherry, a long finish.'],
  ['2026-09-29', 'B', 'A slower October', 'Autumn roast notes', 'Warmer, rounder, a little darker.'],
  // The last ten sends: one layout takes over.
  ['2026-10-06', 'A', 'New: Orchard Espresso', 'Three bags worth knowing', 'Our most reordered roasts.'],
  ['2026-10-13', 'A', 'Back in stock', 'The shelf is full again', 'Three favourites, fresh this week.'],
  ['2026-10-20', 'E', 'Autumn sale: 20% off', 'The autumn sale', 'Ends Sunday at midnight.'],
  ['2026-10-27', 'A', 'Staff picks for November', 'What we are drinking', 'Picked by the people who roast it.'],
  ['2026-11-03', 'B', 'How to store your beans', 'Keep it fresh', 'Three rules, none of them hard.'],
  ['2026-11-10', 'A', 'Gift guide', 'Gifts under $45', 'For the person who has a grinder.'],
  ['2026-11-17', 'A', 'Early access', 'Early access starts now', 'Subscribers shop first.'],
  ['2026-11-20', 'D', 'The story of Decaf Meadow', 'Decaf, done properly', 'It took us two years.'],
  ['2026-11-24', 'A', 'Black Friday is open', 'Black Friday at Northfield', 'Our three bestsellers, bundled.'],
  ['2026-11-27', 'A', 'Last day', 'Last day for the bundle', 'Ends tonight.'],
];

const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const manifest = [];

SENDS.forEach(([date, key, subject, h, sub], i) => {
  const quote = QUOTES[i % QUOTES.length];
  const products = PRODUCTS.slice(i % 3).concat(PRODUCTS).slice(0, 3);
  let featureFlip = false;
  const body = LAYOUTS[key].map((type) => {
    if (type === 'header') return M.header();
    if (type === 'hero') return M.hero({ h, sub, color: i % 2 ? MOSS : CLAY });
    if (type === 'hero-split') return M.heroSplit({ h, sub, color: i % 2 ? CLAY : MOSS });
    if (type === 'grid-3') return M.grid({ products }, 3);
    if (type === 'grid-2') return M.grid({ products }, 2);
    if (type === 'columns-3') return M.columns({ steps: STEPS });
    if (type === 'feature') { featureFlip = !featureFlip; return M.feature({ h: featureFlip ? 'Where it grows' : 'How we roast it', body: 'Shade grown, picked by hand, and roasted in batches small enough to taste every one.' }, !featureFlip); }
    if (type === 'reviews') return M.reviews({ quote: quote[0], who: quote[1] });
    if (type === 'offer') return M.offer({ line: subject + '.', code: 'FIELD' + (10 + i) });
    if (type === 'image') return M.image({ alt: subject, color: SAND });
    if (type === 'text') return M.text({ paras: key === 'C'
      ? ['Hi there,', 'I started Northfield in a shed with a second-hand roaster and a lot of opinions. Six years on, the shed is bigger and the opinions have not changed much.', 'This month I wanted to write to you plainly, without a banner or a countdown, about what we are working on and what we got wrong.', 'Thank you for drinking our coffee. It still surprises me that you do.', 'Dana, founder']
      : ['A short note on what is in this week’s bags and how to get the most out of them.', 'Grind just before you brew, use water just off the boil, and give it four minutes. That is most of it.'] });
    if (type === 'cta') return M.cta({ cta: key === 'C' ? 'Read the full note' : 'Shop the roast' });
    if (type === 'social') return M.social();
    if (type === 'footer') return M.footer();
    throw new Error(type);
  }).join('\n');

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${subject}</title>
<style>body{margin:0;background:#efe7da}a{color:${CLAY}}</style>
</head>
<body style="margin:0;background:#efe7da">
<div style="display:none;max-height:0;overflow:hidden">${sub || 'A note from Northfield Coffee.'}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#efe7da">
<tr><td align="center" style="padding:24px 0">
<!--[if mso]><table width="600"><tr><td><![endif]-->
${body}
<!--[if mso]></td></tr></table><![endif]-->
</td></tr>
</table>
<img src="https://example.com/open.gif" width="1" height="1" alt="">
</body>
</html>
`;
  const file = `${date}-${slug(subject)}.html`;
  writeFileSync(join(out, file), html);
  manifest.push({ file, expected: LAYOUTS[key] });
});

writeFileSync(join(out, 'manifest.json'), JSON.stringify({ brand: 'Northfield Coffee (sample brand, invented)', emails: manifest }, null, 2) + '\n');
console.log(`Wrote ${manifest.length} sample emails to samples/`);
