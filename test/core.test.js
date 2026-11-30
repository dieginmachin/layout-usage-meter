import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { execFileSync, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { join, dirname } from 'node:path';
import { parseHTML, textOf, emailFromHTML, readEmail, classify, tidy, meter, fingerprint, layoutName, dateFromName, toCSV, readFigmaFile, parseFigmaUrl, fetchFigmaFile } from '../src/core/index.js';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');
const fx = (f) => readFileSync(join(here, 'fixtures', f), 'utf8');

test('parser: survives unclosed cells, comments, entities and raw text', () => {
  const t = parseHTML('<table><tr><td>One<td>Two &amp; three<tr><td>Four</table><!-- <b>no</b> --><script>if(a<b){}</script><p>Tail&nbsp;&#169;');
  const cells = [];
  (function walk(n) { if (n.tag === 'td') cells.push(textOf(n)); (n.children || []).forEach(walk); })(t);
  assert.deepEqual(cells, ['One', 'Two & three', 'Four']);
  assert.equal(textOf(t).includes('no'), false);
  assert.ok(textOf(t).endsWith('Tail ©'));
});

test('parser: attributes with > inside quotes', () => {
  const t = parseHTML('<a href="https://x.test/?a=1&amp;b=2" title="a > b">go</a>');
  assert.equal(t.children[0].attrs.href, 'https://x.test/?a=1&b=2');
  assert.equal(t.children[0].attrs.title, 'a > b');
});

test('sample library: every email reads as the layout it was built with', () => {
  const man = JSON.parse(readFileSync(join(root, 'samples', 'manifest.json'), 'utf8'));
  assert.equal(man.emails.length, 28);
  for (const e of man.emails) {
    const got = emailFromHTML(readFileSync(join(root, 'samples', e.file), 'utf8'), { name: e.file });
    assert.deepEqual(got.modules, e.expected, e.file);
    assert.match(got.date, /^2026-\d\d-\d\d$/);
  }
});

test('reader: MJML-style email built from divs', () => {
  const r = readEmail(fx('mjml-style.html'));
  assert.deepEqual(r.modules, ['header', 'hero', 'grid-2', 'footer']);
  assert.equal(r.title, 'Welcome to the club');
});

test('reader: hidden preheader and tracking pixel are ignored', () => {
  const r = readEmail('<body><div style="display:none">Preheader text that is long enough to matter</div><table width="600"><tr><td><h1>Sale</h1><p>Everything is 20% off until Sunday night, no code needed at all.</p></td></tr></table><img src="p.gif" width="1" height="1"></body>');
  assert.deepEqual(r.modules, ['offer']);
});

test('reader: a plain letter is one Text module', () => {
  const r = readEmail('<body><table width="600"><tr><td><p>Hi,</p><p>' + 'A long honest paragraph. '.repeat(12) + '</p><p>Dana</p></td></tr><tr><td><p>' + 'Another paragraph of the letter. '.repeat(8) + '</p></td></tr><tr><td>Company Inc. <a href="#">Unsubscribe</a></td></tr></table></body>');
  assert.deepEqual(r.modules, ['text', 'footer']);
});

test('classify: names win, spacers drop, grids keep their columns', () => {
  assert.equal(classify({ name: 'Product grid', cols: 3 }), 'grid-3');
  assert.equal(classify({ name: 'Spacer 24' }), null);
  assert.equal(classify({ name: 'Reviews / UGC' }), 'reviews');
  assert.equal(classify({ textLen: 0, images: 0 }), null);
  assert.equal(classify({ text: '★★★★★ loved it', textLen: 14, images: 0 }), 'reviews');
  assert.equal(classify({ text: 'shop', textLen: 4, images: 3, cols: 3, prices: 3 }), 'grid-3');
  assert.deepEqual(tidy(['header', 'text', null, 'text', 'heading', 'text', 'footer', 'footer']), ['header', 'text', 'footer']);
});

test('fingerprint: stable, short, order matters', () => {
  const a = fingerprint(['header', 'hero', 'grid-3', 'footer']);
  assert.match(a, /^L-[0-9A-F]{4}$/);
  assert.equal(a, fingerprint(['header', 'hero', 'grid-3', 'footer']));
  assert.notEqual(a, fingerprint(['header', 'grid-3', 'hero', 'footer']));
  assert.equal(layoutName(['header', 'hero', 'grid-3', 'cta', 'footer']), 'Hero · Product grid ×3 · Button');
});

test('dates: read from names, reject impossible days', () => {
  assert.equal(dateFromName('2026-11-24-black-friday.html'), '2026-11-24');
  assert.equal(dateFromName('BF_20261124_v3'), '2026-11-24');
  assert.equal(dateFromName('24-11-2026 Black Friday'), '2026-11-24');
  assert.equal(dateFromName('2026-02-31 nope'), null);
  assert.equal(dateFromName('Welcome 1'), null);
});

test('meter: overuse, resting, variety, streak and the next send', () => {
  const A = ['header', 'hero', 'grid-3', 'footer'], B = ['header', 'text', 'footer'], C = ['header', 'hero', 'reviews', 'footer'];
  const seq = [C, B, C, B, A, A, B, A, A, A];
  const emails = seq.map((modules, i) => ({ id: 'e' + i, name: 'e' + i, date: `2026-01-${String(i + 1).padStart(2, '0')}`, modules }));
  const r = meter(emails, { window: 5, threshold: 40 });
  const byName = Object.fromEntries(r.layouts.map((L) => [L.modules.join('>'), L]));
  assert.equal(r.total, 10);
  assert.equal(r.window, 5);
  assert.equal(byName[A.join('>')].status, 'overused');
  assert.equal(byName[A.join('>')].recent, 4);
  assert.equal(byName[A.join('>')].recentShare, 80);
  assert.equal(byName[C.join('>')].status, 'resting');
  assert.equal(byName[C.join('>')].sendsSince, 7);
  assert.equal(byName[B.join('>')].status, 'steady');
  assert.equal(r.variety, 40);
  assert.equal(r.streak, 3);
  assert.equal(r.next[0].modules.join('>'), C.join('>'));
  assert.equal(r.modules.find((m) => m.type === 'header').count, 10);
  assert.equal(r.modules.find((m) => m.type === 'grid').recent, 4);
  assert.ok(toCSV(r).split('\n')[1].includes('overused'));
});

test('meter: sorts by date whatever order files arrive in; handles one email', () => {
  const r = meter([{ id: 'b', date: '2026-03-02', modules: ['text'] }, { id: 'a', date: '2026-03-01', modules: ['hero'] }]);
  assert.deepEqual(r.sends.map((s) => s.id), ['a', 'b']);
  const one = meter([{ id: 'x', date: null, modules: ['text'] }]);
  assert.equal(one.layouts[0].status, 'steady');
  assert.equal(one.variety, 100);
  assert.equal(meter([]).total, 0);
});

test('figma: finds emails, reads layer names, measures unnamed layers, skips non-emails', () => {
  const emails = readFigmaFile(JSON.parse(fx('figma-file.json')), { fileKey: 'abc123' });
  assert.equal(emails.length, 2);
  assert.deepEqual(emails[0].modules, ['header', 'hero', 'grid-3', 'footer']);
  assert.equal(emails[0].date, '2026-11-24');
  assert.equal(emails[0].group, 'Northfield / Campaigns 2026');
  assert.ok(emails[0].url.includes('node-id=1-1'));
  assert.deepEqual(emails[1].modules, ['header', 'text', 'footer']);
  assert.equal(emails[1].date, null);
});

test('figma: link parsing and API errors are explained', async () => {
  assert.equal(parseFigmaUrl('https://www.figma.com/design/AbCdEf123456789012/My-file?node-id=1-2'), 'AbCdEf123456789012');
  assert.equal(parseFigmaUrl('https://www.figma.com/file/AbCdEf123456789012/x/branch/ZZZ9998887776665/x'), 'AbCdEf123456789012');
  assert.equal(parseFigmaUrl('https://www.figma.com/design/AbCdEf123456789012/branch/ZZZ9998887776665/x'), 'ZZZ9998887776665');
  assert.equal(parseFigmaUrl('nope'), null);
  let seen;
  const ok = await fetchFigmaFile('KEY', 'tok', { fetchImpl: async (url, o) => { seen = { url, o }; return { ok: true, json: async () => ({ document: {} }) }; } });
  assert.deepEqual(ok, { document: {} });
  assert.ok(seen.url.startsWith('https://api.figma.com/v1/files/KEY?depth='));
  assert.equal(seen.o.headers['X-Figma-Token'], 'tok');
  await assert.rejects(fetchFigmaFile('KEY', 'bad', { fetchImpl: async () => ({ ok: false, status: 403 }) }), /refused the token/);
});

test('cli: prints the meter, writes JSON, fails CI on overuse', () => {
  const bin = join(root, 'bin', 'lum.js');
  const out = execFileSync('node', [bin, join(root, 'samples'), '--no-color'], { encoding: 'utf8' });
  assert.match(out, /28 sends · 8 layouts/);
  assert.match(out, /OVERUSED/);
  assert.match(out, /Next send:/);
  const json = JSON.parse(execFileSync('node', [bin, join(root, 'samples'), '--json', '-'], { encoding: 'utf8' }));
  assert.equal(json.total, 28);
  assert.equal(json.summary.overused, 1);
  assert.equal(spawnSync('node', [bin, join(root, 'samples'), '--fail-on-overuse']).status, 1);
  assert.equal(spawnSync('node', [bin, join(root, 'samples'), '--threshold', '90', '--fail-on-overuse']).status, 0);
  assert.equal(spawnSync('node', [bin, '/nope/nothing']).status, 2);
});

test('figma: Emailify-style layer names and YYMMDD send dates', () => {
  const box = (x, y, w, h) => ({ x, y, width: w, height: h });
  const row = (id, name, y, h, extra = {}) => ({ id, name, type: 'FRAME', absoluteBoundingBox: box(0, y, 600, h), children: [], ...extra });
  const img = (id, x, y, w, h) => ({ id, name: '📷 Image', type: 'FRAME', fills: [{ type: 'IMAGE' }], absoluteBoundingBox: box(x, y, w, h) });
  const email = (id, name, x) => ({
    id, name, type: 'FRAME', absoluteBoundingBox: box(x, 0, 600, 2000), children: [
      row(id + 'a', '🚣 Logo Center (Row For Content Columns)', 0, 160),
      row(id + 'b', '🚣 Full Image (Row For Content Columns)', 160, 400, { children: [img(id + 'b1', x, 160, 600, 400)] }),
      row(id + 'c', '🚣 Heading (Row For Content Columns)', 560, 80),
      row(id + 'd', '🚣 Paragraph (Row For Content Columns)', 640, 300),
      row(id + 'e', '🚣 Single Button (Row For Content Columns)', 940, 120),
      row(id + 'f', '3. Product / 2-column', 1060, 320, { children: [
        { id: id + 'f1', name: 'Column', type: 'FRAME', absoluteBoundingBox: box(x + 25, 1060, 270, 320), children: [img(id + 'f1i', x + 25, 1060, 270, 280)] },
        { id: id + 'f2', name: 'Column', type: 'FRAME', absoluteBoundingBox: box(x + 305, 1060, 270, 320), children: [img(id + 'f2i', x + 305, 1060, 270, 280)] },
      ] }),
      row(id + 'g', '3. Product / 2-column', 1380, 320, { children: [
        { id: id + 'g1', name: 'Column', type: 'FRAME', absoluteBoundingBox: box(x + 25, 1380, 270, 320), children: [img(id + 'g1i', x + 25, 1380, 270, 280)] },
        { id: id + 'g2', name: 'Column', type: 'FRAME', absoluteBoundingBox: box(x + 305, 1380, 270, 320), children: [img(id + 'g2i', x + 305, 1380, 270, 280)] },
      ] }),
      row(id + 'h', '🚣 Footer new 1-4', 1700, 200),
      row(id + 'i', '🚣 Paragraph (Row For Content Columns) · legal', 1900, 100),
    ],
  });
  const file = { document: { type: 'DOCUMENT', children: [{ id: '0:1', type: 'CANVAS', name: 'Brand', children: [
    { id: '1:0', type: 'SECTION', name: 'Jan', absoluteBoundingBox: box(0, 0, 3000, 3000), children: [email('1:1', '260113 (BR) New roast', 0), email('1:2', '(XX) 260120 | Brand - Restock', 700)] },
  ] }] } };
  const emails = readFigmaFile(file, { fileKey: 'K' });
  assert.equal(emails.length, 2);
  assert.deepEqual(emails[0].modules, ['header', 'hero', 'text', 'cta', 'grid-2', 'footer']);
  assert.equal(emails[0].date, '2026-01-13');
  assert.equal(emails[1].date, '2026-01-20');
  assert.equal(dateFromName('123456 not a date'), null);
});
