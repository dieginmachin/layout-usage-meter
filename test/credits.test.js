import { test } from 'node:test';
import assert from 'node:assert/strict';
import { toLedger, creditStats, creditNote, instances, suggestions, applySwap, undoSwap, familyOf } from '../src/core/index.js';

const T = {
  launch: ['header', 'hero', 'grid-3', 'reviews', 'footer'],
  note: ['header', 'text', 'cta', 'footer'],
  split: ['header', 'hero-split', 'grid-2', 'footer'],
};
const seq = ['launch', 'note', 'launch', 'split', 'launch', 'launch', 'note', 'launch', 'split', 'launch', 'launch', 'note'];
const emails = seq.map((k, i) => ({ id: 'e' + i, name: k + i, date: `2026-03-${String(i + 1).padStart(2, '0')}`, modules: T[k] }));

test('credits: sections, caps, over, and when a credit comes back', () => {
  const L = toLedger(emails);
  assert.equal(L.emails.length, 12);
  assert.deepEqual(L.emails[0].secs, ['hero', 'grid-3', 'reviews']);
  const s = creditStats(L, 'sections');
  assert.equal(s.cap, 3);
  assert.equal(s.out.hero.u, 6);                    // launch × 6 in the last 10
  assert.deepEqual(s.over.sort(), ['grid-3', 'hero', 'reviews']);
  assert.equal(s.out.text.u, 2);
  assert.equal(s.total, s.keys.length * 3);
  assert.equal(s.left, s.total - s.keys.reduce((a, k) => a + Math.min(s.out[k].u, 3), 0));
  assert.match(creditNote(s.out.hero, 3), /^Over by 3 · back under in \d+ emails$/);
  assert.equal(creditNote({ u: 0, back: 0 }, 3), 'Fresh · not used in the last 10');
  const e = creditStats(L, 'emails');
  assert.equal(e.cap, 2);
  assert.equal(e.keys.length, 3);
  assert.equal(familyOf('grid-3'), 'Grid');
  assert.equal(familyOf('hero-split'), 'Hero');
});

test('credits: focus finds every use, suggests fresher picks, swap and undo', () => {
  const L = toLedger(emails);
  const f = { m: 'sections', n: 'hero' };
  const list = instances(L, f);
  assert.equal(list.length, 6);
  assert.ok(list.every((x) => L.emails[x.i].secs[x.j] === 'hero'));
  const picks = suggestions(L, f);
  assert.ok(picks.length >= 1 && picks.length <= 3);
  assert.equal(familyOf(picks[0]), 'Hero');
  const before = creditStats(L, 'sections').out.hero.u;
  const rec = applySwap(L, f, list[0], picks[0]);
  assert.equal(creditStats(L, 'sections').out.hero.u, before - 1);
  undoSwap(L, rec);
  assert.equal(creditStats(L, 'sections').out.hero.u, before);
  // A section whose whole family is spent still gets picks from other families with credits left.
  for (const n of creditStats(L, 'sections').keys) {
    const p = suggestions(L, { m: 'sections', n });
    const st = creditStats(L, 'sections');
    assert.ok(p.every((k) => st.out[k].u < st.cap), `no spent picks for ${n}`);
    if (st.keys.some((k) => k !== n && st.out[k].u < st.cap)) assert.ok(p.length >= 1, `picks offered for ${n}`);
  }
  // Every other template is already at its cap, so there is nothing fresher to offer.
  const ef = { m: 'emails', n: L.emails[0].t };
  assert.deepEqual(suggestions(L, ef), []);
  // With a fresh template in the book, it is offered and the swap rewrites the email.
  const L2 = toLedger([...emails, { id: 'x', name: 'gift', date: '2026-01-01', modules: ['header', 'image', 'columns-3', 'footer'] }]);
  const ef2 = { m: 'emails', n: L2.emails[1].t };
  const pick = suggestions(L2, ef2)[0];
  assert.ok(pick);
  const er = applySwap(L2, ef2, instances(L2, ef2)[0], pick);
  assert.equal(L2.emails[er.i].t, pick);
  assert.deepEqual(L2.emails[er.i].secs, L2.templates[pick].secs);
});
