#!/usr/bin/env node
// lum: the Layout Usage Meter on the command line.
//   lum ./emails                 meter a folder of HTML emails
//   lum --figma <link> --token   meter a Figma file
import { readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join, basename, extname } from 'node:path';
import { emailFromHTML, meter, toCSV, typeLabel, readFigmaFile, fetchFigmaFile, parseFigmaUrl, DEFAULTS } from '../src/core/index.js';

const HELP = `Layout Usage Meter

Usage
  lum <folder or .html files...> [options]
  lum --figma <file link or key> [--token <figma token>] [options]

Options
  --window <n>        How many recent sends to judge. Default ${DEFAULTS.window}.
  --threshold <pct>   Share of recent sends that counts as overused. Default ${DEFAULTS.threshold}.
  --json <file>       Write the full report as JSON ("-" prints it).
  --csv <file>        Write the layout table as CSV.
  --fail-on-overuse   Exit with code 1 when any layout is overused (for CI).
  --no-color          Plain output.
  -h, --help          Show this.

Dates come from file names (2026-11-24-black-friday.html) or, failing that,
from the file's modified time. The Figma token can also come from the
FIGMA_TOKEN environment variable.`;

const args = process.argv.slice(2);
const opt = { paths: [], window: DEFAULTS.window, threshold: DEFAULTS.threshold };
for (let i = 0; i < args.length; i++) {
  const a = args[i];
  const next = () => { const v = args[++i]; if (v === undefined) fail(`${a} needs a value.`); return v; };
  if (a === '-h' || a === '--help') { console.log(HELP); process.exit(0); }
  else if (a === '--window') opt.window = Number(next());
  else if (a === '--threshold') opt.threshold = Number(next());
  else if (a === '--json') opt.json = next();
  else if (a === '--csv') opt.csv = next();
  else if (a === '--figma') opt.figma = next();
  else if (a === '--token') opt.token = next();
  else if (a === '--fail-on-overuse') opt.fail = true;
  else if (a === '--no-color') opt.noColor = true;
  else if (a.startsWith('-')) fail(`Unknown option ${a}. Try lum --help.`);
  else opt.paths.push(a);
}
function fail(msg) { console.error(msg); process.exit(2); }
if (!Number.isFinite(opt.window) || opt.window < 2) fail('--window must be a number, 2 or more.');
if (!Number.isFinite(opt.threshold) || opt.threshold < 1 || opt.threshold > 100) fail('--threshold must be between 1 and 100.');
if (!opt.paths.length && !opt.figma) { console.log(HELP); process.exit(2); }

const color = !opt.noColor && process.stdout.isTTY && !process.env.NO_COLOR && opt.json !== '-';
const c = (code, s) => (color ? `\x1b[${code}m${s}\x1b[0m` : s);

function collect(p, out) {
  let st;
  try { st = statSync(p); } catch { fail(`Cannot find ${p}`); }
  if (st.isDirectory()) { for (const f of readdirSync(p).sort()) if (!f.startsWith('.')) collect(join(p, f), out); }
  else if (/\.html?$/i.test(extname(p))) out.push({ path: p, mtime: st.mtime });
  return out;
}

const emails = [];
for (const p of opt.paths) {
  for (const f of collect(p, [])) {
    const name = basename(f.path);
    emails.push(emailFromHTML(readFileSync(f.path, 'utf8'), { name, id: `html:${f.path}`, date: f.mtime.toISOString().slice(0, 10) }));
  }
}
if (opt.figma) {
  const key = parseFigmaUrl(opt.figma);
  if (!key) fail('That does not look like a Figma file link or key.');
  const token = opt.token || process.env.FIGMA_TOKEN;
  if (!token) fail('A Figma token is needed: pass --token or set FIGMA_TOKEN.');
  try { emails.push(...readFigmaFile(await fetchFigmaFile(key, token), { fileKey: key })); }
  catch (e) { fail(e.message); }
}
const usable = emails.filter((e) => e.modules.length);
if (!usable.length) fail('No emails found. Point lum at a folder of .html files or a Figma file.');

const report = meter(usable, opt);

if (opt.json) {
  const text = JSON.stringify(report, null, 2) + '\n';
  if (opt.json === '-') { process.stdout.write(text); process.exit(opt.fail && report.summary.overused ? 1 : 0); }
  writeFileSync(opt.json, text);
}
if (opt.csv) writeFileSync(opt.csv, toCSV(report));

const bar = (pct, width = 20) => { const n = Math.round((pct / 100) * width); return '█'.repeat(n) + '░'.repeat(width - n); };
const STATUS = { overused: ['31', 'OVERUSED'], resting: ['34', 'resting'], new: ['32', 'new'], steady: ['90', 'steady'] };

console.log('');
console.log(c('1', `Layout Usage Meter`) + c('90', `  ${report.total} sends · ${report.summary.layouts} layouts · judging the last ${report.window}`));
console.log('');
const vColor = report.variety >= 60 ? '32' : report.variety >= 40 ? '33' : '31';
console.log(`  Variety   ${c(vColor, bar(report.variety))} ${c('1', report.variety + '%')}  ${c('90', `${report.uniqueRecent} layouts across the last ${report.window} sends`)}`);
if (report.streak) console.log(`  Streak    the last ${report.streak} sends used the same layout`);
console.log('');
const nameW = Math.min(44, Math.max(...report.layouts.map((L) => L.name.length)));
for (const L of report.layouts) {
  const [code, label] = STATUS[L.status];
  const name = L.name.length > nameW ? L.name.slice(0, nameW - 1) + '…' : L.name.padEnd(nameW);
  console.log(`  ${c('90', L.id)}  ${name}  ${c(code, bar(L.recentShare, 12))} ${String(L.recent).padStart(2)}/${report.window}  ${c('90', String(L.count).padStart(3) + ' all time')}  ${c(code, label)}`);
}
console.log('');
if (report.summary.overused) {
  const L = report.layouts.find((x) => x.status === 'overused');
  console.log(c('31', `  ${L.id} ran ${L.recent} of the last ${report.window} sends (${Math.round(L.recentShare)}%). The line is ${report.threshold}%.`));
}
if (report.next.length) {
  console.log(`  Next send: ${c('1', report.next[0].name)} ${c('90', `(${report.next[0].id}, rested ${report.next[0].sendsSince} sends)`)}`);
  console.log(c('90', `             ${report.next[0].modules.map(typeLabel).join(' > ')}`));
}
console.log('');
process.exit(opt.fail && report.summary.overused ? 1 : 0);
