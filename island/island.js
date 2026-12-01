// The Island: a glass pill that shows how many fresh layouts you have left,
// opens into meters, and can spotlight every use of a layout on the canvas.
//
//   Rest  → a ring and a count
//   Peek  → hover: what to rest, what is fresh
//   Open  → every layout with its credits, by Sections or by Emails
//   Focus → tap a layout: the canvas dims, matches light up, ← → steps,
//           a fresher pick previews in place, Apply swap, Undo, Done / Stay here
//
// mountIsland(root, { host }) draws it. host is 'web' (a canvas of your
// emails with the Island on top) or 'mac' (the Island alone, in the panel
// of the Mac app, which moves Figma's camera instead of a canvas).
import {
  emailFromHTML, readFigmaFile, fetchFigmaFile, parseFigmaUrl, typeLabel,
  toLedger, creditStats, creditNote, instances, suggestions, applySwap, undoSwap, familyOf, FAMILIES, CREDIT_DEFAULTS,
} from '../src/core/index.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const G = { Hero: 'var(--hero)', Grid: 'var(--grid)', Story: 'var(--story)', Proof: 'var(--proof)' };
const K = 'var(--frameInk)';
const R = (x, y, w, h, f, o = 1, rx = 2) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${rx}" style="fill:${f}" opacity="${o}"/>`;
const ln = (x, y, w) => R(x, y, w, 4, K, 1, 2);

// Each section kind drawn as its real shape, 116 units wide.
function draw(type, c) {
  const n = Number((/-(\d+)$/.exec(type) || [])[1] || 0);
  const b = type.replace(/-\d+$/, '');
  if (b === 'hero') return { h: 96, d: R(0, 0, 116, 66, c) + ln(18, 72, 80) + ln(30, 80, 56) + R(40, 88, 36, 8, c, 1, 4) };
  if (b === 'hero-split') return { h: 62, d: R(0, 2, 54, 58, c) + ln(62, 10, 48) + ln(62, 18, 40) + ln(62, 26, 44) + R(62, 42, 30, 9, c, 1, 4.5) };
  if (b === 'hero-text') return { h: 52, d: R(14, 4, 88, 8, K, 1, 3) + ln(22, 20, 72) + ln(30, 28, 56) + R(40, 40, 36, 8, c, 1, 4) };
  if (b === 'image') return { h: 58, d: R(0, 0, 116, 58, c, 0.85) };
  if (b === 'offer') return { h: 24, d: R(0, 0, 116, 24, c, 1, 4) + R(30, 10, 56, 4, '#fff', 0.9, 2) };
  if (b === 'heading') return { h: 30, d: R(14, 4, 88, 8, K, 1, 3) + ln(30, 20, 56) };
  if (b === 'text') return { h: 74, d: `<circle cx="10" cy="10" r="8" style="fill:${c}"/>` + ln(24, 5, 50) + ln(24, 13, 30) + [26, 34, 42, 50, 58].map((y, i) => ln(0, y, [116, 108, 116, 96, 70][i])).join('') + R(0, 66, 40, 4, c, 1, 2) };
  if (b === 'feature') return { h: 40, d: R(0, 0, 52, 36, c, 0.85) + ln(60, 8, 52) + ln(60, 16, 40) + ln(60, 24, 46) };
  if (b === 'grid') {
    const k = Math.max(2, n || 2);
    const w = (116 - (k - 1) * 4) / k;
    const ih = k === 2 ? 42 : 32;
    return { h: ih + 22, d: Array.from({ length: k }, (_, i) => { const x = i * (w + 4); return R(x, 0, w, ih, c, 0.85) + ln(x + 3, ih + 6, w * 0.75) + ln(x + 3, ih + 14, w * 0.5); }).join('') };
  }
  if (b === 'columns') {
    const k = Math.max(2, n || 2);
    const w = 116 / k;
    return { h: 44, d: Array.from({ length: k }, (_, i) => { const x = i * w; return `<circle cx="${x + w / 2}" cy="11" r="10" style="fill:${c}" opacity=".8"/>` + ln(x + w * 0.15, 28, w * 0.7) + ln(x + w * 0.25, 36, w * 0.5); }).join('') };
  }
  if (b === 'reviews') return { h: 54, d: [0, 1, 2, 3, 4].map((i) => `<circle cx="${40 + i * 9}" cy="6" r="3.5" style="fill:${c}"/>`).join('') + ln(10, 16, 96) + ln(18, 24, 80) + ln(30, 32, 56) + `<circle cx="50" cy="46" r="5" style="fill:${K}"/>` + ln(58, 44, 22) };
  return { h: 28, d: ln(0, 4, 116) + ln(0, 12, 100) + ln(0, 20, 80) };
}
const secColor = (n) => G[familyOf(n)];
const secSVG = (n) => { const s = draw(n, secColor(n)); return `<svg viewBox="0 0 116 ${s.h}" preserveAspectRatio="xMidYMid meet">${s.d}</svg>`; };

const STORE = 'lum:island:v1';
const TEMPLATE = `
<div class="ctrl">
  <div class="seg" role="group" aria-label="Island state">
    <button data-go="rest" aria-pressed="true">Rest</button><button data-go="peek" aria-pressed="false">Peek</button><button data-go="open" aria-pressed="false">Open</button><button data-demo="focus" aria-pressed="false">Focus</button>
  </div>
  <button class="cbtn" data-ctl="add">Add an email</button>
  <button class="cbtn ghost" data-ctl="away">Switch to another app</button>
  <button class="cbtn ghost" data-ctl="reset">Reset</button>
</div>
<p class="tip">Try it: press Focus, step with <kbd>←</kbd> <kbd>→</kbd>, tap a fresher pick to preview it, then Apply swap. Undo or <kbd>Esc</kbd> brings you back.</p>
<div class="stage" data-mode="sections">
  <div class="chrome"><i></i><i></i><i></i><span class="title"></span></div>
  <div class="frames"></div>
  <div class="away-note"></div>
  <div class="island" data-s="rest">
    <button class="layer L-rest" aria-label="Layout usage"></button>
    <div class="layer L-peek"></div>
    <div class="layer L-open"></div>
    <div class="layer L-focus"></div>
    <form class="layer L-setup"></form>
  </div>
  <div class="toast" role="status"><span class="msg"></span><button data-ctl="undo">Undo</button></div>
  <button class="backchip" data-ctl="back"><span class="ar">↩</span><span>Back to where you were</span><kbd>⌘[</kbd></button>
</div>
<input type="file" class="pick" accept=".html,.htm,text/html" multiple hidden>`;

export function mountIsland(root, opts = {}) {
  const host = opts.host || 'web';
  // Hosts outside a plain page (the Mac app, the browser extension) get messages: size, reveal, token.
  const native = (msg) => { if (opts.bridge) { opts.bridge(msg); return true; } if (host === 'ext') { window.parent.postMessage({ lum: msg }, '*'); return true; } try { window.webkit.messageHandlers.lum.postMessage(msg); return true; } catch { return false; } };
  const embedded = host === 'mac' || host === 'ext';
  root.classList.add('lum', `host-${host}`);
  root.innerHTML = TEMPLATE;
  const q = (s) => root.querySelector(s);
  const stage = q('.stage'), island = q('.island'), framesEl = q('.frames');
  const Lrest = q('.L-rest'), Lpeek = q('.L-peek'), Lopen = q('.L-open'), Lfocus = q('.L-focus'), Lsetup = q('.L-setup');
  const toastEl = q('.toast'), chip = q('.backchip');
  if (opts.controls === false) { q('.ctrl').remove(); q('.tip').remove(); }

  const cfg = { window: CREDIT_DEFAULTS.window, caps: { ...CREDIT_DEFAULTS.caps } };
  let raw = [];            // metered emails as read from the source
  let over = {};           // swaps the person applied: id -> { t, secs }
  let source = null;       // { kind: 'sample' | 'html' | 'figma', label, key }
  let pending = [];        // sample sends not on the canvas yet ("Add an email")
  let ledger = { emails: [], templates: {} };
  let mode = 'sections', focus = null, cam = 0, savedCam = null, savedScroll = 0;
  let changed = [], lastAdded = false, undoRec = null, busy = '', returned = '', offlineAt = 0, token = opts.token || '', setupErr = '';
  let toastT, hoverT, returnedT;

  const save = () => { if (opts.restore === false) return; try { localStorage.setItem(STORE, JSON.stringify({ raw, over, source, pending, mode })); } catch { /* private window: still works for this visit */ } };
  const stats = (m) => creditStats(ledger, m, cfg);
  const rebuild = () => { ledger = toLedger(raw.map((e) => (over[e.id] ? { ...e, ...over[e.id] } : e))); };
  const tplName = (id) => (ledger.templates[id] ? ledger.templates[id].name : id);
  const tplSecs = (id) => (ledger.templates[id] ? ledger.templates[id].secs : []);
  function tplSVG(id) {
    let y = 12, body = R(41, 0, 34, 6, K, 1, 3);
    for (const n of tplSecs(id)) { const s = draw(n, secColor(n)); body += `<g transform="translate(0 ${y})">${s.d}</g>`; y += s.h + 8; }
    return `<svg viewBox="0 0 116 ${y}" preserveAspectRatio="xMidYMid meet">${body}</svg>`;
  }
  const thumb = (m, n) => (m === 'sections' ? `<span class="th s">${secSVG(n)}</span>` : `<span class="th e">${tplSVG(n)}</span>`);
  const colorOf = (m, n) => (m === 'sections' ? secColor(n) : (tplSecs(n)[0] ? secColor(tplSecs(n)[0]) : G.Story));
  const label = (m, n) => (m !== 'sections' ? tplName(n) : typeLabel(n).toLowerCase().includes(familyOf(n).toLowerCase()) ? typeLabel(n) : `${familyOf(n)} · ${typeLabel(n)}`);
  const short = (m, n) => (m === 'sections' ? typeLabel(n) : tplName(n));
  const num = (i) => String(i + 1).padStart(2, '0');
  const brand = () => (source ? source.label : 'No file');
  const edited = (e) => e.secs.join() !== tplSecs(e.t).join();

  function ring(size, stroke, s, grey) {
    const r = (size - stroke) / 2, c = 2 * Math.PI * r, p = s.total ? s.left / s.total : 0;
    const col = grey ? 'var(--fg3)' : p > 0.66 ? 'var(--ok)' : 'var(--hero)';
    return `<svg width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" style="transform:rotate(-90deg);flex:none"><circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" style="stroke:var(--track)" stroke-width="${stroke}"/><circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" style="stroke:${col};transition:stroke-dashoffset .7s var(--spring)" stroke-width="${stroke}" stroke-linecap="round" stroke-dasharray="${c}" stroke-dashoffset="${c * (1 - p)}"/></svg>`;
  }
  const segs = (o, cap, col) => `<div class="tr">${Array.from({ length: Math.max(cap, Math.min(o.u, cap + 4)) }, (_, i) => `<b style="background:${i < o.u ? (i >= cap ? 'var(--warn)' : col) : 'var(--track)'}"></b>`).join('')}</div>`;

  /* ---------- canvas ---------- */
  function renderFrames() {
    const n = ledger.emails.length, start = n - cfg.window;
    stage.classList.toggle('empty', !n && host === 'web');
    q('.title').textContent = source ? `${source.label}${source.kind === 'figma' ? ' — Figma' : ''}` : 'No file watched';
    q('.away-note').textContent = !n ? 'Nothing on the canvas yet. Tap the pill to watch a file.' : 'Figma is in the background, so the Island is hidden.';
    framesEl.innerHTML = ledger.emails.map((e, i) => `<div class="em${i < start ? ' old' : ''}${i === n - 1 && lastAdded ? ' new' : ''}" data-i="${i}"><span class="tagf"></span><span class="cap" title="${esc(e.name)}"><b>${num(i)}</b> · ${esc(e.name)}${edited(e) ? ' <i>· edited</i>' : ''}${i < start ? ' · outside window' : ''}</span><div class="hd"></div>${e.secs.map((s, j) => `<div class="sec" data-s="${esc(s)}" data-j="${j}"><span class="tagf"></span>${secSVG(s)}</div>`).join('')}<div class="ft"></div></div>`).join('');
  }
  const homeCam = () => Math.min(0, stage.clientWidth - 48 - (ledger.emails.length * 154 - 22));
  function setCam(x) { cam = x; framesEl.style.transform = `translateX(${x}px)`; updateChip(); }
  function camTo(i) {
    const target = stage.clientWidth / 2 - (24 + i * 154 + 66);
    setCam(Math.max(homeCam(), Math.min(0, target)));
    const e = ledger.emails[i];
    if (embedded && e && e.url) native({ type: 'reveal', url: e.url });
  }

  /* ---------- focus ---------- */
  function applyFocus() {
    renderFrames();
    stage.classList.toggle('focusing', !!focus);
    if (!focus) { renderRest(); return; }
    stage.dataset.mode = focus.m;
    stage.style.setProperty('--fc', colorOf(focus.m, focus.n));
    const list = instances(ledger, focus, cfg);
    focus.list = list;
    if (!list.length) { renderFocus(); renderRest(); return; }
    focus.k = Math.min(focus.k, list.length - 1);
    list.forEach((x, k) => {
      const em = framesEl.querySelector(`.em[data-i="${x.i}"]`);
      em.classList.add('has');
      const el = focus.m === 'sections' ? em.querySelector(`.sec[data-j="${x.j}"]`) : em;
      el.classList.add('hit');
      if (k === focus.k) el.classList.add('cur');
      el.querySelector('.tagf').textContent = `${short(focus.m, focus.n)} · ${k + 1}/${list.length}`;
    });
    if (focus.pick) {
      const x = list[focus.k], em = framesEl.querySelector(`.em[data-i="${x.i}"]`);
      if (focus.m === 'sections') {
        const el = em.querySelector(`.sec[data-j="${x.j}"]`);
        el.classList.add('preview');
        el.innerHTML = `<span class="tagf">Preview · ${esc(short('sections', focus.pick))}</span>` + secSVG(focus.pick);
      } else {
        em.classList.add('preview');
        em.querySelectorAll('.sec').forEach((n) => n.remove());
        em.querySelector('.ft').insertAdjacentHTML('beforebegin', tplSecs(focus.pick).map((n) => `<div class="sec">${secSVG(n)}</div>`).join(''));
        em.querySelector('.tagf').textContent = `Preview · ${short('emails', focus.pick)}`;
      }
    }
    camTo(list[focus.k].i);
    renderFocus(); renderRest();
  }
  function doSwap() {
    if (!focus || !focus.pick) return;
    const x = focus.list[focus.k];
    const rec = applySwap(ledger, focus, x, focus.pick);
    const e = ledger.emails[x.i];
    undoRec = { ...rec, id: e.id, hadOver: over[e.id], focus: { m: focus.m, n: focus.n, k: focus.k } };
    over[e.id] = { t: e.t, secs: [...e.secs] };
    changed = focus.m === 'sections' ? [rec.pick] : [rec.pick, ...tplSecs(rec.pick)];
    focus.pick = null;
    save();
    toast(`Swapped ${short(focus.m, rec.old)} → ${short(focus.m, rec.pick)} in email ${num(x.i)}`, true);
    if (!instances(ledger, focus, cfg).length) { const m = focus.m; focus = null; renderAll(); if (savedCam !== null) setCam(savedCam); savedCam = null; mode = m; renderOpen(); go('open'); }
    else renderAll();
    setTimeout(() => { changed = []; }, 1500);
  }
  function undo() {
    if (!undoRec) return;
    const r = undoRec; undoRec = null;
    undoSwap(ledger, r);
    if (r.hadOver) over[r.id] = r.hadOver; else delete over[r.id];
    save();
    if (savedCam === null) savedCam = cam;
    focus = { ...r.focus, pick: null };
    go('focus'); renderAll();
    toastEl.classList.remove('on');
  }
  function toast(msg, canUndo = false) {
    q('.toast .msg').textContent = msg;
    q('.toast button').hidden = !canUndo;
    toastEl.classList.add('on');
    clearTimeout(toastT);
    toastT = setTimeout(() => { toastEl.classList.remove('on'); if (canUndo) undoRec = null; sync(); }, canUndo ? 7000 : 3200);
    sync();
  }
  function startFocus(m, n) {
    if (island.dataset.s === 'open') { const l = island.querySelector('.list'); savedScroll = l ? l.scrollTop : 0; }
    if (savedCam === null) savedCam = cam;
    mode = m;
    focus = { m, n, k: 0 };
    go('focus'); applyFocus();
  }
  function stepFocus(d) { if (!focus || !focus.list.length) return; focus.pick = null; focus.k = (focus.k + d + focus.list.length) % focus.list.length; applyFocus(); }
  function restoreList() { requestAnimationFrame(() => { const l = island.querySelector('.list'); if (l) l.scrollTop = savedScroll; }); }
  function endFocus() { // Done / Esc: the camera and the list both go back
    if (!focus) return;
    const m = focus.m; focus = null; applyFocus();
    if (savedCam !== null) setCam(savedCam);
    savedCam = null; mode = m; renderOpen(); go('open'); restoreList();
  }
  function stayHere() { focus = null; applyFocus(); go('rest'); }
  function goBack() {
    if (savedCam === null) return;
    if (focus) { endFocus(); return; }
    setCam(savedCam); savedCam = null; renderOpen(); go('open'); restoreList();
  }
  function updateChip() { chip.classList.toggle('on', savedCam !== null && !focus && Math.abs(cam - savedCam) > 4); }

  /* ---------- island layers ---------- */
  function renderRest() {
    if (busy) { Lrest.innerHTML = `<span class="spin"></span><span class="dim">${esc(busy)}</span>`; return fit(); }
    if (!ledger.emails.length) { Lrest.innerHTML = `<span class="plus">+</span><span>Watch this file?</span>`; return fit(); }
    const s = stats('sections'), bump = changed.length ? ' bump' : '';
    if (focus && focus.list) {
      Lrest.innerHTML = `<span class="fdot"></span><span>${esc(short(focus.m, focus.n))}</span><span class="dim num">${focus.list.length ? focus.k + 1 : 0}/${focus.list.length}</span><span class="sepv"></span><span class="dim" data-act="end" role="button" aria-label="End focus">✕</span>`;
    } else if (returned) {
      Lrest.innerHTML = `${ring(22, 4, s)}<span class="num bump">+1</span><span class="dim">${esc(returned)} back</span>`;
    } else if (offlineAt) {
      const mins = Math.max(1, Math.round((Date.now() - offlineAt) / 60000));
      Lrest.innerHTML = `${ring(22, 4, s, true)}<span class="num dim">${s.left}</span><span class="dim">· ${mins} min ago</span>`;
    } else {
      Lrest.innerHTML = `${ring(22, 4, s)}<span class="num${bump}">${s.left}</span><span class="dim">fresh</span>${s.over.length ? `<span class="sepv"></span><span class="wdot"></span><span>${s.over.length} over</span>` : ''}`;
    }
    updateChip(); fit();
  }
  function renderPeek() {
    if (!ledger.emails.length) { Lpeek.innerHTML = ''; return; }
    const s = stats('sections'), e = stats('emails');
    const rows = [
      ...s.over.map((k) => ({ m: 'sections', k, c: '<span class="chip w">Rest it</span>', sub: `used ${s.out[k].u}× in ${cfg.window} · limit ${s.cap}` })),
      ...e.keys.filter((k) => e.out[k].u >= e.cap).sort((a, b) => e.out[b].u - e.out[a].u).slice(0, 1).map((k) => ({ m: 'emails', k, c: `<span class="chip w">${e.out[k].u > e.cap ? 'Rest it' : 'Last use'}</span>`, sub: `email · used ${e.out[k].u}× in ${cfg.window} · limit ${e.cap}` })),
      ...s.keys.filter((k) => s.out[k].u === 0).map((k) => ({ m: 'sections', k, c: '<span class="chip f">Fresh</span>', sub: `not used in the last ${cfg.window}` })),
    ].slice(0, 4);
    Lpeek.innerHTML = `<div class="ghead"><span class="live${offlineAt ? ' off' : ''}"></span><span class="nm">${esc(brand())} · last ${Math.min(cfg.window, ledger.emails.length)} emails</span><span style="margin-left:auto;white-space:nowrap"><span class="num">${s.left}</span> fresh</span></div>` +
      rows.map((r) => `<button type="button" class="prow" data-f="${r.m}|${esc(r.k)}">${thumb(r.m, r.k)}<span class="grow">${esc(label(r.m, r.k))}<small>${r.sub}</small></span>${r.c}</button>`).join('') +
      `<button type="button" class="more" data-go="open">See all ${s.keys.length} layouts</button>`;
  }
  function row(k, s) {
    const o = s.out[k], ov = o.u > s.cap, hl = changed.includes(k);
    return `<button type="button" class="mrow${hl ? ' hl' : ''}" data-f="${mode}|${esc(k)}">${thumb(mode, k)}<span class="grow"><span class="l"><span>${esc(short(mode, k))}</span><span class="num" style="font-weight:500;${ov ? 'color:var(--warn)' : ''}">${o.u}/${s.cap}</span></span>${segs(o, s.cap, colorOf(mode, k))}<small>${creditNote(o, s.cap, cfg.window)}</small></span><span class="eye">Focus ›</span></button>`;
  }
  function renderOpen() {
    if (!ledger.emails.length) { Lopen.innerHTML = ''; return; }
    const s = stats(mode), bump = changed.length ? ' bump' : '', l = island.querySelector('.list'), keep = l ? l.scrollTop : 0;
    let list = '';
    if (mode === 'sections') {
      for (const g of FAMILIES) {
        const ks = s.keys.filter((k) => familyOf(k) === g);
        if (!ks.length) continue;
        list += `<div class="grp"><span>${g}</span><span>${ks.reduce((a, k) => a + Math.min(s.out[k].u, s.cap), 0)}/${ks.length * s.cap}</span></div>` + ks.map((k) => row(k, s)).join('');
      }
    } else {
      list = `<div class="grp"><span>Email templates</span><span>${s.spent}/${s.total}</span></div>` + [...s.keys].sort((a, b) => s.out[b].u - s.out[a].u).map((k) => row(k, s)).join('');
    }
    const famBar = mode === 'sections'
      ? FAMILIES.map((g) => `<b style="flex-basis:${s.keys.filter((k) => familyOf(k) === g).reduce((a, k) => a + Math.min(s.out[k].u, s.cap), 0) / s.total * 100}%;background:${G[g]}"></b>`).join('')
      : s.keys.map((k) => `<b style="flex-basis:${Math.min(s.out[k].u, s.cap) / s.total * 100}%;background:${colorOf('emails', k)}"></b>`).join('');
    Lopen.innerHTML = `<div class="oh"><div class="t"><span class="live${offlineAt ? ' off' : ''}"></span><h3>Layout usage</h3><span class="dim" style="font-size:12px">${esc(brand())}</span><button type="button" class="x gear" data-go="setup" aria-label="Change the watched file" title="Change the watched file">⋯</button><button type="button" class="x" data-go="rest" aria-label="Close">✕</button></div>
      <div class="iseg" role="group" aria-label="Count by"><button type="button" data-mode="sections" aria-pressed="${mode === 'sections'}">Sections</button><button type="button" data-mode="emails" aria-pressed="${mode === 'emails'}">Emails</button></div>
      <div class="sum">${ring(50, 7, s, !!offlineAt)}<div><span class="num big${bump}">${s.left}</span> <span class="dim">of ${s.total} fresh</span><small>${mode === 'sections' ? `${s.keys.length} section layouts · ${s.cap} uses each` : `${s.keys.length} email templates · ${s.cap} uses each`} per ${cfg.window} emails</small></div></div></div>
      <div class="bar">${famBar}<b style="flex:1;background:transparent"></b></div>
      <div class="list">${list}</div>
      <div class="of"><span>Tap any layout to find it ${embedded ? 'in Figma' : 'on the canvas'}</span><span><kbd>⌘⇧L</kbd></span></div>`;
    const nl = island.querySelector('.list');
    if (nl) nl.scrollTop = keep;
  }
  function renderFocus() {
    if (!focus) return;
    const s = stats(focus.m), o = s.out[focus.n] || { u: 0 }, n = focus.list.length;
    const where = focus.list.map((x) => num(x.i)).join(', ');
    const sug = suggestions(ledger, focus, cfg);
    const curE = n ? ledger.emails[focus.list[focus.k].i] : null, cur = n ? num(focus.list[focus.k].i) : '';
    const swap = n && sug.length ? `<div class="swap"><div class="lbl"><span>Swap ${n > 1 ? 'this one' : 'it'} for</span><span>${focus.pick ? 'Previewing on email ' + cur : (focus.m === 'sections' ? (sug.every((k) => familyOf(k) === familyOf(focus.n)) ? 'Same family, least used' : 'Least used, credits left') : 'Least used templates')}</span></div>
      <div class="opts">${sug.map((k) => { const u = s.out[k].u; return `<button type="button" class="opt" data-act="pick" data-v="${esc(k)}" aria-pressed="${focus.pick === k}">${thumb(focus.m, k)}<span>${esc(short(focus.m, k))}</span><small>${u ? u + '/' + s.cap + ' used' : 'Fresh'}</small></button>`; }).join('')}</div></div>` : '';
    const facts = focus.pick ? `<button type="button" data-act="cancel">Cancel</button><button type="button" class="pri" data-act="apply">Apply swap <kbd>↵</kbd></button>` : `<button type="button" data-act="done">↩ Done <kbd>esc</kbd></button><button type="button" class="pri" data-act="stay">Stay here</button>`;
    const here = curE ? `<div class="here"><b>Email ${cur}</b><span title="${esc(curE.name)}">${esc(curE.name)}${curE.date ? ' · ' + curE.date : ''}</span>${curE.url ? `<a href="${esc(curE.url)}" target="_blank" rel="noopener" data-act="reveal">Open in Figma ↗</a>` : ''}</div>` : '';
    Lfocus.innerHTML = `<div class="fh">${thumb(focus.m, focus.pick || focus.n)}<div class="grow"><h4>${esc(label(focus.m, focus.n))}</h4><small>${n ? `${n} use${n > 1 ? 's' : ''} in the last ${cfg.window} · emails ${where}` : `Not used in the last ${cfg.window} emails`}</small></div>
      <div class="step"><button type="button" data-act="prev" aria-label="Previous match">‹</button><span class="num">${n ? focus.k + 1 : 0}/${n}</span><button type="button" data-act="next" aria-label="Next match">›</button></div></div>
      ${here}${swap}<div class="facts">${facts}</div>`;
    fit();
  }
  function renderSetup() {
    const has = ledger.emails.length > 0;
    Lsetup.innerHTML = `<div class="t"><h3>Watch a file</h3><button type="button" class="x" data-go="${has ? 'open' : 'rest'}" aria-label="Close">✕</button></div>
      <p>Paste the Figma file your emails live in. The Island reads the frames that look like emails, straight from Figma. Read only.</p>
      <label>Figma file link<input name="link" placeholder="https://www.figma.com/design/…" autocomplete="off" value="${source && source.kind === 'figma' ? esc('https://www.figma.com/design/' + source.key) : esc(opts.fileUrl || '')}"></label>
      <label>Personal access token<input name="token" type="password" placeholder="${token ? 'Saved. Paste a new one to replace it.' : 'figd_…  (scope: File content, read)'}" autocomplete="off"></label>
      ${setupErr ? `<div class="err" role="alert">${esc(setupErr)}</div>` : ''}
      <button class="go" ${busy ? 'disabled' : ''}>${busy ? 'Counting…' : 'Watch this file'}</button>
      <span class="or">Or without Figma</span>
      <div class="alt"><button type="button" data-ctl="html">HTML emails…</button><button type="button" data-ctl="sample">Sample library</button></div>`;
    fit();
  }
  function renderAll() { renderFrames(); renderRest(); renderPeek(); renderOpen(); if (focus) applyFocus(); if (island.dataset.s === 'setup') renderSetup(); fit(); }

  // Peek, Focus and Setup are as tall as their content.
  function fit() {
    const s = island.dataset.s;
    const layer = { peek: Lpeek, focus: Lfocus, setup: Lsetup }[s];
    if (layer) island.style.setProperty('--h', layer.offsetHeight + 'px'); else island.style.removeProperty('--h');
    if (s === 'rest') { const w = Math.max(120, Math.ceil(restWidth()) + 2); island.style.setProperty('--w', w + 'px'); } else island.style.removeProperty('--w');
    sync();
  }
  function restWidth() {
    const probe = document.createElement('span');
    probe.style.cssText = 'position:absolute;visibility:hidden;display:inline-flex;gap:9px;padding:0 14px 0 9px;font-size:13px;white-space:nowrap;align-items:center';
    probe.innerHTML = Lrest.innerHTML;
    island.append(probe);
    const w = probe.offsetWidth;
    probe.remove();
    return w;
  }
  // The Mac panel resizes itself around the Island.
  function sync() {
    if (!embedded) return;
    const cs = getComputedStyle(island);
    const W = { rest: 226, peek: 384, open: 404, focus: 404, setup: 404 }, H = { rest: 38, peek: 318, open: 580, focus: 262, setup: 400 }, st = island.dataset.s;
    const w = parseFloat(island.style.getPropertyValue('--w')) || W[st] || 226, h = parseFloat(island.style.getPropertyValue('--h')) || parseFloat(cs.getPropertyValue('--h')) || H[st] || 38;
    root.style.setProperty('--ih', h + 'px');
    native({ type: 'size', w, h, toast: toastEl.classList.contains('on'), state: island.dataset.s });
  }
  function go(st) {
    if (st === 'setup') { setupErr = ''; }
    island.dataset.s = st;
    if (st === 'setup') renderSetup();
    root.querySelectorAll('.ctrl .seg button').forEach((b) => b.setAttribute('aria-pressed', (b.dataset.go || b.dataset.demo) === st));
    fit();
  }

  /* ---------- data ---------- */
  function load(kind, label, emails, extra = {}) {
    const before = ledger.emails.length ? stats('sections') : null;
    raw = emails.filter((e) => e.modules && e.modules.length);
    source = { kind, label, ...extra.source };
    pending = extra.pending || [];
    if (!extra.keepSwaps) over = {};
    offlineAt = 0; focus = null; savedCam = null; undoRec = null;
    stage.classList.remove('away', 'focusing');
    rebuild(); save();
    renderAll(); setCam(homeCam());
    return before;
  }
  async function loadSample(count = 20) {
    busy = 'Counting 28 emails…'; renderRest();
    try {
      const base = new URL('../samples/', import.meta.url);
      const man = await (await fetch(new URL('manifest.json', base))).json();
      const all = await Promise.all(man.emails.map(async (e) => emailFromHTML(await (await fetch(new URL(e.file, base))).text(), { name: e.file, id: `sample:${e.file}` })));
      busy = '';
      // Start partway through the year so "Add an email" has real sends to add.
      load('sample', 'Northfield Coffee (sample)', all.slice(0, count), { pending: all.slice(count) });
    } catch { busy = ''; renderAll(); toast('Could not load the samples. Serve the folder over http (npm start).'); }
  }
  async function loadFiles(fileList) {
    const files = [...fileList].filter((f) => /\.html?$/i.test(f.name) || f.type === 'text/html');
    if (!files.length) { toast('Those are not HTML files.'); return; }
    busy = `Counting ${files.length} email${files.length > 1 ? 's' : ''}…`; renderRest();
    const emails = [];
    for (const f of files) emails.push(emailFromHTML(await f.text(), { name: f.name, id: `html:${f.webkitRelativePath || f.name}:${f.size}`, date: new Date(f.lastModified).toISOString().slice(0, 10) }));
    busy = '';
    if (source && source.kind === 'html') {           // adding to the same set
      const known = new Set(raw.map((e) => e.id));
      addEmails(emails.filter((e) => !known.has(e.id)));
    } else load('html', files.length === 1 ? files[0].name : `${files.length} HTML emails`, emails);
    if (island.dataset.s === 'setup') go('rest');
  }
  async function loadFigma(link, tok, quiet = false) {
    const key = parseFigmaUrl(link);
    if (!key) throw new Error('That does not look like a Figma file link.');
    if (!tok) throw new Error('Paste a Figma personal access token.');
    if (!quiet) { busy = 'Counting frames…'; renderRest(); if (island.dataset.s === 'setup') renderSetup(); }
    try {
      const file = await fetchFigmaFile(key, tok);
      const emails = readFigmaFile(file, { fileKey: key });
      if (!emails.length) throw new Error('No email frames found. Emails are frames 320 to 900 wide, taller than they are wide.');
      busy = '';
      token = tok;
      const same = source && source.kind === 'figma' && source.key === key;
      if (same) refreshWith(emails); else load('figma', file.name || 'Figma file', emails, { source: { key } });
    } catch (e) { busy = ''; throw e; }
  }
  // New sends arrive: numbers roll, changed rows highlight, credits may come back.
  function addEmails(list) {
    if (!list.length) return;
    const before = stats('sections');
    raw.push(...list);
    rebuild(); save();
    const after = stats('sections');
    const last = ledger.emails[ledger.emails.length - 1];
    changed = [...last.secs, last.t];
    lastAdded = true;
    const back = after.keys.find((k) => before.out[k] && after.out[k].u < before.out[k].u && before.out[k].u <= before.cap + 1);
    renderAll();
    if (!focus && savedCam === null) setCam(homeCam());
    if (back && !focus) { returned = typeLabel(back); clearTimeout(returnedT); renderRest(); returnedT = setTimeout(() => { returned = ''; renderRest(); }, 3000); }
    setTimeout(() => { changed = []; lastAdded = false; }, 1500);
  }
  function refreshWith(emails) {
    const sig = (l) => l.map((e) => e.id + ':' + e.modules.join('>')).join('|');
    offlineAt = 0;
    if (sig(emails) === sig(raw)) { renderAll(); return; }
    const known = new Set(raw.map((e) => e.id));
    const fresh = emails.filter((e) => !known.has(e.id));
    const keptOver = {};
    for (const e of emails) if (over[e.id]) keptOver[e.id] = over[e.id];
    over = keptOver;
    raw = emails.filter((e) => known.has(e.id));
    rebuild();
    if (fresh.length) addEmails(fresh); else { changed = ['*']; save(); renderAll(); setTimeout(() => { changed = []; }, 1500); }
  }
  async function refresh() {
    if (!source || source.kind !== 'figma' || !token) return;
    try { await loadFigma(source.key, token, true); }
    catch { if (!offlineAt) offlineAt = Date.now(); renderAll(); }
  }

  /* ---------- events ---------- */
  root.addEventListener('click', (ev) => {
    const t = ev.target;
    const ctl = t.closest('[data-ctl]');
    if (ctl) {
      const c = ctl.dataset.ctl;
      if (c === 'undo') undo();
      else if (c === 'back') goBack();
      else if (c === 'html') q('.pick').click();
      else if (c === 'sample') { loadSample().then(() => go('rest')); }
      else if (c === 'add') {
        stage.classList.remove('away'); q('[data-ctl=away]').textContent = 'Switch to another app';
        if (source && source.kind === 'sample' && pending.length) { const next = pending.shift(); addEmails([next]); save(); }
        else if (source && source.kind === 'sample') toast('That was the last sample send. Reset to start over.');
        else if (source && source.kind === 'figma') refresh();
        else q('.pick').click();
      }
      else if (c === 'away') { const a = stage.classList.toggle('away'); ctl.textContent = a ? 'Return to Figma' : 'Switch to another app'; }
      else if (c === 'reset') {
        over = {}; undoRec = null; toastEl.classList.remove('on'); changed = []; focus = null; savedCam = null; mode = 'sections';
        stage.classList.remove('away', 'focusing'); q('[data-ctl=away]').textContent = 'Switch to another app';
        if (source && source.kind === 'sample') loadSample().then(() => go('rest')); else { rebuild(); save(); renderAll(); setCam(homeCam()); go('rest'); }
      }
      return;
    }
    const act = t.closest('[data-act]');
    if (act) {
      const a = act.dataset.act;
      if (a === 'reveal') { if (embedded) { ev.preventDefault(); native({ type: 'reveal', url: act.getAttribute('href') }); } return; }
      ev.stopPropagation();
      if (a === 'pick') { focus.pick = focus.pick === act.dataset.v ? null : act.dataset.v; applyFocus(); }
      else if (a === 'apply') doSwap();
      else if (a === 'cancel') { focus.pick = null; applyFocus(); }
      else if (a === 'prev') stepFocus(-1);
      else if (a === 'next') stepFocus(1);
      else if (a === 'done') endFocus();
      else if (a === 'stay' || a === 'end') stayHere();
      return;
    }
    const f = t.closest('[data-f]');
    if (f) { const [m, n] = f.dataset.f.split('|'); startFocus(m, n); return; }
    const md = t.closest('[data-mode]');
    if (md && md.closest('.island')) { mode = md.dataset.mode; save(); renderOpen(); return; }
    const g = t.closest('[data-go]');
    if (g) {
      if (!ledger.emails.length && g.dataset.go !== 'rest') { go('setup'); return; }
      if (focus) stayHere();
      if (g.dataset.go === 'open') renderOpen();
      if (g.dataset.go === 'peek') renderPeek();
      go(g.dataset.go); return;
    }
    const demo = t.closest('[data-demo]');
    if (demo) {
      if (!ledger.emails.length) { go('setup'); return; }
      const s = stats('sections');
      startFocus('sections', s.over.slice(-1)[0] || [...s.keys].sort((a, b) => s.out[b].u - s.out[a].u)[0]); return;
    }
    if (t.closest('.L-rest')) {
      if (busy) return;
      if (!ledger.emails.length) go('setup'); else if (focus) go('focus'); else { renderOpen(); go('open'); }
      return;
    }
    // Clicking back into the canvas mid-focus folds the Island to a pill that keeps your place.
    if (focus && t.closest('.stage') && !t.closest('.island') && !t.closest('.toast') && island.dataset.s === 'focus') { go('rest'); }
  });
  Lsetup.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const data = new FormData(Lsetup);
    const link = String(data.get('link') || '').trim(), tok = String(data.get('token') || '').trim() || token;
    setupErr = '';
    try {
      await loadFigma(link, tok);
      if (embedded) native({ type: 'token', value: tok });
      go('rest');
    } catch (e) { setupErr = e.message === 'Failed to fetch' || e.message === 'Load failed' ? 'Could not reach Figma. Check your connection.' : e.message; renderRest(); renderSetup(); }
  });
  q('.pick').addEventListener('change', (ev) => { loadFiles(ev.target.files); ev.target.value = ''; });
  island.addEventListener('mouseenter', () => { clearTimeout(hoverT); if (island.dataset.s === 'rest' && !focus && !busy && ledger.emails.length) hoverT = setTimeout(() => { renderPeek(); go('peek'); }, 150); });
  island.addEventListener('mouseleave', () => { clearTimeout(hoverT); if (island.dataset.s === 'peek') hoverT = setTimeout(() => go('rest'), 400); });
  const onKey = (e) => {
    const toggleKey = (e.metaKey || e.ctrlKey) && e.shiftKey && e.key.toLowerCase() === 'l';
    // On a host page (Figma in the browser) keys belong to the page unless the Island has focus.
    if (opts.keyScope && !toggleKey && !opts.keyScope(e)) return;
    if (e.target.matches && e.target.matches('input,textarea')) { if (e.key === 'Escape' && island.dataset.s === 'setup') go(ledger.emails.length ? 'open' : 'rest'); return; }
    if (focus && e.key === 'ArrowRight') { e.preventDefault(); stepFocus(1); }
    else if (focus && e.key === 'ArrowLeft') { e.preventDefault(); stepFocus(-1); }
    else if (focus && focus.pick && e.key === 'Enter') { e.preventDefault(); doSwap(); }
    else if (e.key === 'Escape') { if (focus && focus.pick) { focus.pick = null; applyFocus(); } else if (focus) endFocus(); else go('rest'); }
    else if ((e.metaKey || e.ctrlKey) && e.key === '[') { e.preventDefault(); goBack(); }
    else if ((e.metaKey || e.ctrlKey) && e.shiftKey && e.key.toLowerCase() === 'l') { e.preventDefault(); toggle(); }
  };
  document.addEventListener('keydown', onKey);
  // Dropping files on the stage works like "HTML emails…".
  stage.addEventListener('dragover', (e) => { if (e.dataTransfer && [...e.dataTransfer.types].includes('Files')) e.preventDefault(); });
  stage.addEventListener('drop', (e) => { if (e.dataTransfer && e.dataTransfer.files.length) { e.preventDefault(); loadFiles(e.dataTransfer.files); } });
  const onResize = () => { if (focus && focus.list && focus.list.length) camTo(focus.list[focus.k].i); else if (savedCam === null) setCam(homeCam()); fit(); };
  window.addEventListener('resize', onResize);

  function toggle() { // ⌘⇧L
    if (!ledger.emails.length) { go(island.dataset.s === 'setup' ? 'rest' : 'setup'); return; }
    if (island.dataset.s === 'open') go('rest'); else if (focus) go('focus'); else { renderOpen(); go('open'); }
  }

  // Keep the Island as tall as its content, also when fonts or a late
  // stylesheet (the extension's) change the size after the first paint.
  if (typeof ResizeObserver === 'function') {
    const ro = new ResizeObserver(() => { const st = island.dataset.s; if (st === 'peek' || st === 'focus' || st === 'setup') fit(); });
    [Lpeek, Lfocus, Lsetup].forEach((l) => ro.observe(l));
  }

  /* ---------- start ---------- */
  try {
    const saved = JSON.parse(localStorage.getItem(STORE) || 'null');
    if (saved && Array.isArray(saved.raw) && saved.raw.length && opts.restore !== false) {
      raw = saved.raw; over = saved.over || {}; source = saved.source || null; pending = saved.pending || []; mode = saved.mode === 'emails' ? 'emails' : 'sections';
    }
  } catch { /* nothing saved */ }
  rebuild(); renderAll(); setCam(homeCam()); go('rest');
  if (!raw.length && opts.sample) loadSample(opts.sample === true ? 20 : opts.sample);

  // What the host (the page, or the Mac app) can call.
  const api = {
    go, toggle, refresh, loadSample, loadFiles, loadFigma, startFocus, stepFocus, endFocus, stayHere, goBack, undo,
    pick: (k) => { if (focus) { focus.pick = k; applyFocus(); } }, apply: doSwap, addNext: () => q('[data-ctl=add]') ? q('[data-ctl=add]').click() : null,
    setAway: (a) => { stage.classList.toggle('away', !!a); }, setToken: (t) => { token = t || ''; },
    setFileUrl: (u) => { opts.fileUrl = u; if (island.dataset.s === 'setup') renderSetup(); },
    clear: () => { raw = []; over = {}; source = null; pending = []; focus = null; rebuild(); renderAll(); go('rest'); },
    get state() { return { s: island.dataset.s, mode, focus: focus && { m: focus.m, n: focus.n, k: focus.k, pick: focus.pick, matches: focus.list ? focus.list.length : 0 }, emails: ledger.emails.length, source, sections: ledger.emails.length ? stats('sections') : null, templates: ledger.emails.length ? stats('emails') : null, chip: chip.classList.contains('on'), toast: toastEl.classList.contains('on') ? q('.toast .msg').textContent : '', cam }; },
    destroy() { document.removeEventListener('keydown', onKey); window.removeEventListener('resize', onResize); },
  };
  return api;
}
