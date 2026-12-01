// Landing page. The hero demo is the real meter: it fetches the sample
// emails and runs the same reader the app uses.
import { emailFromHTML, meter, typeLabel, typeColor } from '../src/core/index.js';
import { wire } from '../app/wire.js';
import { mountIsland } from '../island/island.js';

const $ = (s, el = document) => el.querySelector(s);
const PALETTE = ['#2383e2', '#d9730d', '#0f7b6c', '#ad1a72', '#6940a5', '#dfab01', '#0b6e99', '#e03e3e', '#64473a', '#787774'];
const STATUS = { overused: 'Overused', resting: 'Resting', new: 'New', steady: 'Steady' };
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const still = matchMedia('(prefers-reduced-motion:reduce)').matches;

function count(el, to, ms = 900) {
  if (still) { el.textContent = to; return; }
  const t0 = performance.now();
  const tick = (t) => {
    const p = Math.min(1, (t - t0) / ms);
    el.textContent = Math.round(to * (1 - Math.pow(1 - p, 3)));
    if (p < 1) requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}

async function demo() {
  const rows = $('#dRows');
  try {
    const base = new URL('../samples/', import.meta.url);
    const man = await (await fetch(new URL('manifest.json', base))).json();
    const emails = await Promise.all(man.emails.map(async (e) => emailFromHTML(await (await fetch(new URL(e.file, base))).text(), { name: e.file })));
    const r = meter(emails);
    const colors = new Map();
    for (const s of r.sends) if (!colors.has(s.layout)) colors.set(s.layout, PALETTE[colors.size % PALETTE.length]);

    rows.innerHTML = r.layouts.slice(0, 6).map((L) => `<div class="d-row" style="--c:${colors.get(L.id)}">
      ${wire(L.modules)}
      <span><span class="nm" style="display:block">${esc(L.name)}</span><span class="id">${L.id}</span></span>
      <span class="bar"><i data-w="${Math.min(100, L.recentShare)}"></i><u></u></span>
      <span class="n">${L.recent}<small>/${r.window}</small></span>
      <span class="pill ${L.status}">${STATUS[L.status]}</span></div>`).join('');

    const play = () => {
      count($('#dVar'), r.variety); count($('#dSends'), r.total); count($('#dLayouts'), r.summary.layouts); count($('#dOver'), r.summary.overused, 500);
      $('#dGauge').style.width = r.variety + '%';
      [...rows.children].forEach((row, i) => setTimeout(() => {
        row.classList.add('in');
        const bar = row.querySelector('.bar i');
        requestAnimationFrame(() => { bar.style.width = bar.dataset.w + '%'; });
      }, still ? 0 : 120 + i * 110));
    };
    const io = new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) { io.disconnect(); play(); } }, { threshold: 0.25 });
    io.observe($('#rdemo'));
    shots(r, colors);
  } catch (e) {
    rows.innerHTML = '<p class="d-wait">The live demo needs the page to be served over http. <a href="app/?demo" style="text-decoration:underline">Open the app</a> instead.</p>';
    shots(null, new Map());
  }
}

// The four feature pictures, drawn from the same report when it is there.
function shots(r, colors) {
  const A = r ? r.layouts[0] : { id: 'L-ADE1', name: 'Hero · Product grid ×3 · Button', modules: ['header', 'hero', 'grid-3', 'cta', 'footer'] };
  const cA = colors.get(A.id) || PALETTE[0];

  $('#fFinger').innerHTML = `<div class="fp" style="--c:${cA}">${wire(A.modules)}
    <ol>${A.modules.map((m, i) => `<li style="--i:${i};--c:${typeColor(m)}">${esc(typeLabel(m))}</li>`).join('')}</ol>
    <span class="id">${A.id}</span></div>`;

  const list = r ? [r.layouts[0], r.layouts[1], r.layouts.find((L) => L.status === 'resting') || r.layouts[2]] : [];
  $('#fOver').innerHTML = `<div class="ov">${list.map((L) => `<div style="--c:${colors.get(L.id)}"><span class="bar"><i style="--w:${Math.max(3, Math.min(100, L.recentShare))}%"></i><u></u></span><span class="pill ${L.status}">${STATUS[L.status]}</span></div>`).join('')}</div>`;

  // A month of sends: the last calendar month in the report.
  let cal = '';
  if (r) {
    const last = r.sends[r.sends.length - 1].date;
    const [y, m] = last.split('-').map(Number);
    const first = new Date(Date.UTC(y, m - 1, 1));
    const lead = (first.getUTCDay() + 6) % 7;
    const days = new Date(Date.UTC(y, m, 0)).getUTCDate();
    const by = new Map(r.sends.filter((s) => s.date && s.date.startsWith(last.slice(0, 7))).map((s) => [Number(s.date.slice(8)), s.layout]));
    let i = 0;
    for (let c = 0; c < Math.ceil((lead + days) / 7) * 7; c++) {
      const d = c - lead + 1;
      const ok = d >= 1 && d <= days;
      cal += `<span>${ok ? d : ''}${ok && by.has(d) ? `<b style="--c:${colors.get(by.get(d))};--i:${i++}"></b>` : ''}</span>`;
    }
  }
  $('#fCal').innerHTML = `<div class="mc">${cal}</div>`;

  const N = r && r.next[0];
  $('#fNext').innerHTML = N ? `<div class="nx" style="--c:${colors.get(N.id)}">${wire(N.modules)}<div><small>Next send</small><b>${esc(N.name)}</b><span>Rested ${N.sendsSince} sends. Last used ${N.lastUsed}.</span></div></div>` : '';
}

/* use cases */
const CASES = [
  ['Freelance designers', 'One designer, a few brands', 'You know you lean on the same hero and grid. The meter shows how often, per brand, so you can rotate before the client asks why every email looks the same.'],
  ['Agencies', 'Many brands, many hands', 'Different designers reach for the same three templates. Meter each brand file and see which accounts are stuck on one layout and which have a library going unused.'],
  ['In-house CRM teams', 'Three sends a week, every week', 'At that pace nobody remembers what went out a month ago. The calendar shows it, and the meter picks a rested layout for the next brief.'],
  ['Template libraries', 'Find out what is earning its place', 'You built forty layouts. Twelve get used. The resting list tells you which ones to bring back and which to retire.'],
  ['Pre-send reviews', 'One more check before approval', 'Drop the new email in with the last ten. If it pushes a layout over your line, you see it before it ships.'],
  ['CI checks', 'A build that fails on repeats', 'If your emails live in a repo, run the command on every push. It exits with code 1 when a layout crosses your line.'],
];
function cases() {
  const pills = $('.pills');
  let at = 0;
  pills.innerHTML = CASES.map((c, i) => `<button role="tab" aria-selected="${i === 0}" data-i="${i}">${c[0]}</button>`).join('');
  $('#cT').textContent = String(CASES.length).padStart(2, '0');
  const show = (i) => {
    at = (i + CASES.length) % CASES.length;
    $('#cN').textContent = String(at + 1).padStart(2, '0');
    $('#cH').textContent = CASES[at][1];
    $('#cP').textContent = CASES[at][2];
    pills.querySelectorAll('button').forEach((b, k) => b.setAttribute('aria-selected', k === at));
  };
  pills.addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) show(Number(b.dataset.i)); });
  $('#cPrev').addEventListener('click', () => show(at - 1));
  $('#cNext').addEventListener('click', () => show(at + 1));
  show(0);
}

/* small things */
document.addEventListener('click', async (e) => {
  const b = e.target.closest('.copy');
  if (!b) return;
  try { await navigator.clipboard.writeText(b.dataset.copy); b.textContent = 'Copied'; }
  catch { // clipboard blocked: select the command so ⌘C works
    const code = b.parentElement.querySelector('code');
    if (code) { const r = document.createRange(); r.selectNodeContents(code); const s = getSelection(); s.removeAllRanges(); s.addRange(r); }
    b.textContent = 'Press ⌘C';
  }
  setTimeout(() => { b.textContent = 'Copy'; }, 1600);
});

document.querySelectorAll('.band h2, .feat, .two > div, .plan, .node, .case, .video, .faq, .dmg, .steps').forEach((el) => el.classList.add('reveal'));
const io = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } }), { threshold: 0.15, rootMargin: '0px 0px -40px 0px' });
document.querySelectorAll('.reveal').forEach((el) => io.observe(el));

// Star count, only if GitHub answers and there is at least one. No number is shown otherwise.
fetch('https://api.github.com/repos/dieginmachin/layout-usage-meter').then((r) => (r.ok ? r.json() : null)).then((d) => {
  if (d && typeof d.stargazers_count === 'number' && d.stargazers_count > 0) { const s = $('#stars'); s.textContent = '★ ' + d.stargazers_count; s.hidden = false; }
}).catch(() => {});

cases();
demo();
// The hero is the real Island over 20 sample emails. It never saves to this browser.
window.lum = mountIsland($('#island'), { host: 'web', sample: 20, restore: false });
