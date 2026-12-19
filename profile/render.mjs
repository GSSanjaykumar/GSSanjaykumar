// Draws every card as an animated SVG (light + dark) and writes README.md
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import subsetFont from 'subset-font';
import * as si from 'simple-icons';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.dirname(ROOT);
const cfg = JSON.parse(fs.readFileSync(path.join(ROOT, 'config.json'), 'utf8'));
const OUT = path.join(ROOT, 'cards');
fs.mkdirSync(OUT, { recursive: true });

const dataPath = path.join(ROOT, 'data/github.json');
const data = fs.existsSync(dataPath) ? JSON.parse(fs.readFileSync(dataPath, 'utf8')) : null;
const SAMPLE = !data;

// ---------- theme ----------
const THEMES = {
  light: { dark: false, card: '#FBF3EC', border: '#EAD3CC', text: '#1E0B0C', sub: '#7A5E5A', tile: '#F6E9E1', sweep: '#E1141A',
    stops: ['#F1E2DD', '#F7C6BF', '#F08A80', '#E1141A', '#9A0B10'] },
  dark: { dark: true, card: '#140A0B', border: '#2E1A1C', text: '#FBF3EC', sub: '#A98F8B', tile: '#1C1011', sweep: '#FFFFFF',
    stops: ['#24100F', '#5A0D12', '#9A1218', '#E1141A', '#FF5A5E'] },
};
const hex2 = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const lerpHex = (a, b, t) => { const A = hex2(a), B = hex2(b); return '#' + A.map((v, i) => Math.round(v + (B[i] - v) * t).toString(16).padStart(2, '0')).join(''); };
const shade7 = (T, i) => { const p = (i / 7) * 4, k = Math.min(3, Math.floor(p)); return lerpHex(T.stops[k], T.stops[k + 1], p - k); };

// ---------- helpers ----------
const e = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const unesc = (s) => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&amp;/g, '&');
const A = (k, d = 0) => `class="a ${k}" style="animation-delay:${d.toFixed(2)}s"`;
const frame = (w, h, T) => `<rect x=".5" y=".5" width="${w - 1}" height="${h - 1}" rx="14" fill="${T.card}" stroke="${T.border}"/>`;
const txt = (x, y, s, o = {}) => {
  const { size = 16, fill = 'currentColor', w = 400, anchor = 'start', k, d = 0, ls } = o;
  return `<text x="${x}" y="${y}" font-size="${size}" font-weight="${w}" fill="${fill}" text-anchor="${anchor}"${ls ? ` letter-spacing="${ls}"` : ''}${k ? ' ' + A(k, d) : ''}>${e(s)}</text>`;
};
const dots = (T) => [0, 1, 2].map((i) => `<circle cx="${36 + i * 22}" cy="34" r="6" fill="${T.stops[3 - i]}"/>`).join('');
const wrap = (s, n) => { const out = []; let line = ''; for (const w of s.split(' ')) { if ((line + ' ' + w).trim().length > n) { out.push(line); line = w; } else line = (line + ' ' + w).trim(); } if (line) out.push(line); return out; };
const clip = (s, n) => (s.length > n ? s.slice(0, n - 3) + '...' : s);
const compact = (n) => (n >= 1000 ? (n / 1000).toFixed(n >= 10000 ? 0 : 1).replace(/\.0$/, '') + 'k' : String(n));
const fmtDate = (iso) => new Date(iso + 'T00:00:00Z').toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
const hash7 = (s) => { let h = 2166136261; for (const c of s) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return (h >>> 0).toString(16).padStart(8, '0').slice(0, 7); };
const rngFor = (seed) => () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const sampleTag = (T, x, y) => (SAMPLE ? txt(x, y, 'Sample data', { size: 11, fill: T.sub, anchor: 'end' }) : '');

// ---------- fonts ----------
const fdir = path.join(REPO, 'node_modules/@fontsource/jetbrains-mono/files');
const F400 = fs.readFileSync(path.join(fdir, 'jetbrains-mono-latin-400-normal.woff2'));
const F700 = fs.readFileSync(path.join(fdir, 'jetbrains-mono-latin-700-normal.woff2'));

async function build(w, h, T, body, { dur = 13, title = '' } = {}) {
  const chars = [...new Set([...body.matchAll(/>([^<>]+)<\/text>/g)].map((m) => unesc(m[1])).join('') + '0123456789')].join('');
  const b400 = (await subsetFont(F400, chars, { targetFormat: 'woff2' })).toString('base64');
  const b700 = (await subsetFont(F700, chars, { targetFormat: 'woff2' })).toString('base64');
  const css = `
@font-face{font-family:JB;font-weight:400;src:url(data:font/woff2;base64,${b400}) format('woff2')}
@font-face{font-family:JB;font-weight:700;src:url(data:font/woff2;base64,${b700}) format('woff2')}
svg{font-family:JB,ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;--b:${T.stops[4]}}
.a{animation-duration:${dur}s;animation-iteration-count:infinite;animation-fill-mode:backwards;animation-timing-function:cubic-bezier(.2,.8,.2,1);transform-box:fill-box;transform-origin:center}
.pop{animation-name:pop}.drop{animation-name:drop}.fade{animation-name:fade}.flip{animation-name:flip}
.grow{animation-name:grow;transform-origin:50% 0}.light{animation-name:light;animation-timing-function:ease-out}
.cover{animation-name:cover;transform-origin:100% 50%;animation-timing-function:steps(24)}
.sweep{animation-name:sweep;animation-timing-function:ease-in-out}
.ring{animation-name:ring}
.rise{animation-name:rise;transform-origin:50% 100%}
@keyframes pop{0%{opacity:0;transform:scale(.2)}3%{opacity:1;transform:scale(1.18)}5%,90%{opacity:1;transform:scale(1)}97%,100%{opacity:0;transform:scale(.4)}}
@keyframes drop{0%{opacity:0;transform:translateY(-44px)}4%{opacity:1;transform:translateY(0)}90%{opacity:1;transform:none}97%,100%{opacity:0;transform:translateY(10px)}}
@keyframes fade{0%{opacity:0}5%,90%{opacity:1}97%,100%{opacity:0}}
@keyframes flip{0%{opacity:0;transform:scaleY(0)}5%{opacity:1;transform:scaleY(1.06)}7%,90%{opacity:1;transform:scaleY(1)}97%,100%{opacity:0;transform:scaleY(.2)}}
@keyframes grow{0%{opacity:1;transform:scaleY(0)}22%,90%{opacity:1;transform:scaleY(1)}97%,100%{opacity:0;transform:scaleY(1)}}
@keyframes light{0%,2%{fill:var(--f)}6%,88%{fill:var(--b)}96%,100%{fill:var(--f)}}
@keyframes cover{0%{opacity:1;transform:scaleX(1)}12%{opacity:1;transform:scaleX(0)}13%,90%{opacity:0;transform:scaleX(0)}97%,100%{opacity:1;transform:scaleX(1)}}
@keyframes sweep{0%,24%{opacity:0;transform:translateX(0)}26%{opacity:1}44%{opacity:1;transform:translateX(840px)}46%,100%{opacity:0;transform:translateX(840px)}}
@keyframes rise{0%{opacity:0;transform:scaleY(0)}6%{opacity:1;transform:scaleY(1.08)}9%,90%{opacity:1;transform:scaleY(1)}97%,100%{opacity:0;transform:scaleY(.2)}}
@keyframes ring{0%,3%{stroke-opacity:0;fill-opacity:.4}7%,90%{stroke-opacity:1;fill-opacity:1}97%,100%{stroke-opacity:0;fill-opacity:.4}}
@media (prefers-reduced-motion:reduce){.a{animation:none!important}}`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" color="${T.text}" role="img" aria-label="${e(title)}"><title>${e(title)}</title><style>${css}</style>${body}</svg>`;
}

// ---------- icons ----------
const siBySlug = new Map(Object.values(si).filter((v) => v && typeof v === 'object' && v.slug).map((v) => [v.slug, v]));
const missingIcons = [];
function icon(slug, x, y, size, color, short = '</>') {
  const ic = siBySlug.get(slug);
  const s = size / 24;
  if (ic) return `<g transform="translate(${x} ${y}) scale(${s})"><path d="${ic.path}" fill="${color}"/></g>`;
  missingIcons.push(slug);
  if (slug === 'gmail') return `<g transform="translate(${x} ${y}) scale(${s})" fill="none" stroke="${color}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="5" width="20" height="14" rx="2"/><polyline points="2,7 12,14 22,7"/></g>`;
  if (short === '</>') return `<g transform="translate(${x} ${y}) scale(${s})" fill="none" stroke="${color}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="8,6 2,12 8,18"/><polyline points="16,6 22,12 16,18"/></g>`;
  return `<g><rect x="${x}" y="${y}" width="${size}" height="${size}" rx="${size * 0.2}" fill="${color}"/><text x="${x + size / 2}" y="${y + size * 0.7}" font-size="${size * 0.5}" font-weight="700" text-anchor="middle" fill="#fff">${e(short)}</text></g>`;
}


// original brand colour for a logo, nudged only when it would be invisible on the card
const lumOf = (h) => { const [r, g, b] = hex2(h).map((v) => v / 255); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
const BRAND_OVERRIDE = { openjdk: '#ED8B00' };
function brandColor(slug, T) {
  const ic = siBySlug.get(slug);
  if (!ic) return T.stops[3];
  const base = BRAND_OVERRIDE[slug] || '#' + ic.hex;
  let c = base;
  if (T.dark) { for (let t = 0.1; lumOf(c) < 0.3 && t <= 1; t += 0.1) c = lerpHex(base, '#FFFFFF', t); }
  else if (lumOf(c) > 0.9) c = lerpHex(c, '#000000', 0.35);
  return c;
}

// ---------- face ----------
const GLYPHS = {
  A: '.###./#...#/#...#/#####/#...#/#...#/#...#', B: '####./#...#/#...#/####./#...#/#...#/####.', C: '.###./#...#/#..../#..../#..../#...#/.###.',
  D: '####./#...#/#...#/#...#/#...#/#...#/####.', E: '#####/#..../#..../####./#..../#..../#####', F: '#####/#..../#..../####./#..../#..../#....',
  G: '.###./#...#/#..../#.###/#...#/#...#/.###.', H: '#...#/#...#/#...#/#####/#...#/#...#/#...#', I: '.###./..#../..#../..#../..#../..#../.###.',
  J: '..###/...#./...#./...#./...#./#..#./.##..', K: '#...#/#..#./#.#../##.../#.#../#..#./#...#', L: '#..../#..../#..../#..../#..../#..../#####',
  M: '#...#/##.##/#.#.#/#.#.#/#...#/#...#/#...#', N: '#...#/##..#/#.#.#/#..##/#...#/#...#/#...#', O: '.###./#...#/#...#/#...#/#...#/#...#/.###.',
  P: '####./#...#/#...#/####./#..../#..../#....', Q: '.###./#...#/#...#/#...#/#.#.#/#..#./.##.#', R: '####./#...#/#...#/####./#.#../#..#./#...#',
  S: '.####/#..../#..../.###./....#/....#/####.', T: '#####/..#../..#../..#../..#../..#../..#..', U: '#...#/#...#/#...#/#...#/#...#/#...#/.###.',
  V: '#...#/#...#/#...#/#...#/#...#/.#.#./..#..', W: '#...#/#...#/#...#/#.#.#/#.#.#/##.##/#...#', X: '#...#/#...#/.#.#./..#../.#.#./#...#/#...#',
  Y: '#...#/#...#/.#.#./..#../..#../..#../..#..', Z: '#####/....#/...#./..#../.#.../#..../#####',
  '-': '...../...../...../#####/...../...../.....', '.': '...../...../...../...../...../.##../.##..',
};

async function faceGrid() {
  const file = ['avatar.jpg', 'avatar.jpeg', 'avatar.png', 'avatar.webp'].map((f) => path.join(ROOT, f)).find((f) => fs.existsSync(f));
  if (!file) return null;
  const meta = await sharp(file).metadata();
  const c = cfg.photoCrop || { left: 0.13, top: 0.055, size: 0.74 };
  const S = Math.round(meta.width * c.size);
  const N = 400;
  const { data: px } = await sharp(file)
    .extract({ left: Math.round(meta.width * c.left), top: Math.round(meta.width * c.top), width: S, height: S })
    .resize(N, N).blur(1.5).flatten({ background: '#ffffff' }).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  // flood-fill the smooth background from the top and sides; outlines stop it
  const bg = new Uint8Array(N * N);
  const q = [];
  const seed = (x, y) => { const i = y * N + x; if (!bg[i]) { bg[i] = 1; q.push(i); } };
  for (let x = 0; x < N; x++) seed(x, 0);
  for (let y = 0; y < N * 0.6; y++) { seed(0, y | 0); seed(N - 1, y | 0); }
  const tol = cfg.photoTolerance ?? 12;
  for (let h = 0; h < q.length; h++) {
    const i = q[h], x = i % N, y = (i / N) | 0;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx, ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= N || ny >= N) continue;
      const j = ny * N + nx;
      if (bg[j]) continue;
      const d = Math.abs(px[i * 3] - px[j * 3]) + Math.abs(px[i * 3 + 1] - px[j * 3 + 1]) + Math.abs(px[i * 3 + 2] - px[j * 3 + 2]);
      if (d <= tol) { bg[j] = 1; q.push(j); }
    }
  }
  const G = 40, B = N / G;
  const lum = [];
  for (let r = 0; r < G; r++) for (let cc = 0; cc < G; cc++) {
    let n = 0, sum = 0;
    for (let y = r * B; y < (r + 1) * B; y++) for (let x = cc * B; x < (cc + 1) * B; x++) {
      const i = y * N + x;
      if (!bg[i]) { n++; sum += 0.299 * px[i * 3] + 0.587 * px[i * 3 + 1] + 0.114 * px[i * 3 + 2]; }
    }
    lum.push(n >= B * B * 0.5 ? sum / n : null);
  }
  const vals = lum.filter((v) => v !== null).sort((a, b) => a - b);
  const lo = vals[Math.floor(vals.length * 0.04)], hi = vals[Math.floor(vals.length * 0.96)];
  const t = lum.map((v) => {
    if (v === null) return null;
    const lin = Math.min(1, Math.max(0, (v - lo) / (hi - lo)));
    const rank = vals.indexOf(v) / (vals.length - 1);
    return 0.5 * lin + 0.5 * rank;
  });
  return { G, t };
}
const FACE = await faceGrid();

// ---------- calendar & stats ----------
const today = new Date(); today.setUTCHours(0, 0, 0, 0);
const sunday = new Date(today); sunday.setUTCDate(today.getUTCDate() - today.getUTCDay());
const start = new Date(sunday); start.setUTCDate(start.getUTCDate() - 52 * 7);
const iso = (d) => d.toISOString().slice(0, 10);
const calMap = new Map();
if (data) for (const d of data.calendar) calMap.set(d.date, d.count);
const weeks = [];
{
  const rng = rngFor(11);
  let n = 0;
  for (let w = 0; w < 53; w++) {
    const col = [];
    for (let d = 0; d < 7; d++) {
      const dt = new Date(start); dt.setUTCDate(start.getUTCDate() + w * 7 + d);
      if (dt > today) { col.push(null); continue; }
      let count;
      if (data) count = calMap.get(iso(dt)) ?? 0;
      else { const r = rng(); count = r < 0.5 ? 0 : Math.floor(rng() * rng() * 10) + 1; if (n >= 150 && n < 166) count = Math.max(count, 2); }
      n++;
      col.push({ date: iso(dt), count });
    }
    weeks.push(col);
  }
}
const windowDays = weeks.flat().filter(Boolean);
const nz = windowDays.map((d) => d.count).filter((c) => c > 0).sort((a, b) => a - b);
const q1 = nz[Math.floor(nz.length * 0.25)] ?? 1, q2 = nz[Math.floor(nz.length * 0.5)] ?? 2, q3 = nz[Math.floor(nz.length * 0.75)] ?? 3;
const level = (c) => (c <= 0 ? 0 : c <= q1 ? 1 : c <= q2 ? 2 : c <= q3 ? 3 : 4);

function streaks(days) {
  let best = null, cur = null;
  for (let i = 0; i < days.length; i++) {
    if (days[i].count > 0) { if (!cur) cur = { s: i, e: i }; cur.e = i; if (!best || cur.e - cur.s > best.e - best.s) best = { ...cur }; } else cur = null;
  }
  let end = days.length - 1;
  if (end >= 0 && days[end].count === 0) end--;
  let s = end;
  while (s >= 0 && days[s].count > 0) s--;
  const current = end >= 0 && days[end].count > 0 ? { s: s + 1, e: end } : null;
  return { best, current };
}
const allDays = data ? data.calendar : windowDays;
const allS = streaks(allDays);
const winS = streaks(windowDays);
const STATS = data ? data.stats : { commits: 412, prs: 23, issues: 9, stars: 17, repos: 21, total: windowDays.reduce((s, d) => s + d.count, 0) };
const LANGS = data && data.languages.length ? data.languages : [{ name: 'Python', size: 58 }, { name: 'Java', size: 18 }, { name: 'JavaScript', size: 12 }, { name: 'C', size: 7 }, { name: 'Jupyter Notebook', size: 5 }];

// ---------- cards ----------
async function header(T, mode) {
  const W = 1280, H = 420;
  let b = frame(W, H, T);
  if (FACE) {
    const cell = 9, fx = 50, fy = 30;
    for (let r = 0; r < FACE.G; r++) for (let c = 0; c < FACE.G; c++) {
      const t = FACE.t[r * FACE.G + c];
      const x = fx + c * cell, y = fy + r * cell;
      if (t === null) { b += `<rect x="${x}" y="${y}" width="7.4" height="7.4" rx="1.8" fill="${T.stops[0]}"/>`; continue; }
      const tt = Math.min(1, Math.max(0, (t - 0.5) * 1.35 + 0.5));
      const lv = mode === 'dark' ? 2 + Math.round(tt * 5) : 2 + Math.round((1 - tt) * 5);
      b += `<rect ${A('pop', ((c + r * 0.6) / 64) * 3.4)} x="${x}" y="${y}" width="7.4" height="7.4" rx="1.8" fill="${shade7(T, lv)}"/>`;
    }
  }
  const name = cfg.name.slice(0, 8).toUpperCase();
  const nameCols = name.length * 5 + (name.length - 1);
  let cell = 22;
  if (nameCols * cell > 770) cell = Math.floor(770 / nameCols);
  const cols = Math.floor(770 / cell);
  const gx = 470, gy = 100;
  const off = Math.floor((cols - nameCols) / 2);
  const on = new Set();
  [...name].forEach((ch, i) => (GLYPHS[ch] || '...../...../...../...../...../...../.....').split('/').forEach((row, r) => [...row].forEach((v, c) => { if (v === '#') on.add(`${r},${off + i * 6 + c}`); })));
  const rng = rngFor(5);
  const sq = cell - 4;
  for (let r = 0; r < 7; r++) for (let c = 0; c < cols; c++) {
    const rv = rng();
    const lv = rv < 0.55 ? 0 : rv < 0.93 ? 1 : 2;
    const x = gx + c * cell, y = gy + r * cell;
    if (on.has(`${r},${c}`)) b += `<rect class="a light" style="animation-delay:${(0.6 + (c / cols) * 2.4).toFixed(2)}s;--f:${T.stops[lv]}" x="${x}" y="${y}" width="${sq}" height="${sq}" rx="3" fill="${T.stops[4]}"/>`;
    else b += `<rect x="${x}" y="${y}" width="${sq}" height="${sq}" rx="3" fill="${T.stops[lv]}"/>`;
  }
  b = `<defs><linearGradient id="sw" x1="0" x2="1"><stop offset="0" stop-color="${T.sweep}" stop-opacity="0"/><stop offset=".5" stop-color="${T.sweep}" stop-opacity="${mode === 'dark' ? 0.4 : 0.3}"/><stop offset="1" stop-color="${T.sweep}" stop-opacity="0"/></linearGradient></defs>` + b;
  b += `<rect ${A('sweep', 0)} opacity="0" x="${gx - 120}" y="${gy - 4}" width="120" height="${7 * cell + 4}" fill="url(#sw)"/>`;
  b += txt(gx, 72, `$ whoami`, { size: 16, fill: T.sub, k: 'fade', d: 0.2 });
  b += txt(gx, gy + 7 * cell + 56, cfg.role, { size: 24, w: 700, k: 'fade', d: 2.6 });
  b += txt(gx, gy + 7 * cell + 90, cfg.subtitle, { size: 15, fill: T.sub, k: 'fade', d: 2.9 });
  b += txt(gx, gy + 7 * cell + 116, `@ ${cfg.location}`, { size: 15, fill: T.stops[3], k: 'fade', d: 3.2 });
  return build(W, H, T, b, { dur: 14, title: `${cfg.name}: ${cfg.role}` });
}

async function about(T) {
  const W = 1280, rowH = 58, n = cfg.about.length, H = 100 + n * rowH;
  let b = frame(W, H, T) + dots(T) + txt(112, 39, 'git log --graph --oneline', { size: 15, fill: T.sub });
  b += `<rect ${A('grow', 0.3)} x="62.5" y="92" width="3" height="${(n - 1) * rowH + 4}" fill="${T.stops[2]}"/>`;
  cfg.about.forEach((c, i) => {
    const cy = 94 + i * rowH, d = 0.5 + i * 0.7;
    b += `<circle ${A('pop', d)} cx="64" cy="${cy}" r="7" fill="${T.card}" stroke="${T.stops[3]}" stroke-width="3"/>`;
    const h = hash7(c.msg + c.when);
    b += txt(96, cy + 6, h, { size: 17, w: 700, fill: T.stops[3], k: 'fade', d });
    let mx = 96 + 7 * 10.2 + 16;
    if (i === 0) { b += txt(mx, cy + 6, '(HEAD -> main)', { size: 17, w: 700, fill: T.stops[4], k: 'fade', d }); mx += 14 * 10.2 + 12; }
    const maxc = Math.floor((W - 40 - 11 * 10.2 - 20 - mx) / 10.2);
    b += txt(mx, cy + 6, clip(c.msg, maxc), { size: 17, k: 'fade', d: d + 0.1 });
    b += txt(W - 40, cy + 6, c.when, { size: 15, fill: T.sub, anchor: 'end', k: 'fade', d: d + 0.1 });
  });
  return build(W, H, T, b, { title: 'About: git log of recent work' });
}

async function stack(T) {
  const W = 1280, per = 8, rows = Math.ceil(cfg.stack.length / per), H = 74 + rows * 116 + 10;
  let b = frame(W, H, T) + txt(40, 44, '~/stack', { size: 18, w: 700 }) + txt(W - 40, 44, `${cfg.stack.length} tools`, { size: 14, fill: T.sub, anchor: 'end' });
  cfg.stack.forEach((s, i) => {
    const r = Math.floor(i / per), c = i % per;
    const x = 46 + c * 150, y = 70 + r * 116;
    b += `<g ${A('flip', 0.3 + i * 0.2)}><rect x="${x}" y="${y}" width="138" height="104" rx="10" fill="${T.tile}" stroke="${T.border}"/>${icon(s.slug, x + 51, y + 18, 36, brandColor(s.slug, T))}${txt(x + 69, y + 84, s.name, { size: 14, anchor: 'middle' })}</g>`;
  });
  return build(W, H, T, b, { title: 'Tech stack' });
}

async function stats(T) {
  const W = 630, H = 340;
  let b = frame(W, H, T) + txt(36, 44, '~/stats', { size: 18, w: 700 }) + sampleTag(T, W - 36, 44);
  const items = [['commits', STATS.commits], ['PRs', STATS.prs], ['issues', STATS.issues], ['stars', STATS.stars], ['repos', STATS.repos]];
  const pitch = (W - 72) / 5, base = 290;
  items.forEach(([label, v], i) => {
    const cx = 36 + pitch * i + pitch / 2;
    const n = v <= 0 ? 0 : Math.min(12, Math.max(1, Math.round((12 * Math.log(1 + v)) / Math.log(10001))));
    for (let k = 0; k < n; k++) {
      b += `<rect ${A('drop', 0.3 + i * 0.3 + k * 0.07)} x="${cx - 27}" y="${base - (k + 1) * 18 + 3}" width="54" height="15" rx="3" fill="${k === n - 1 ? T.stops[4] : T.stops[3]}"/>`;
    }
    b += txt(cx, base - n * 18 - 6, compact(v), { size: 20, w: 700, anchor: 'middle', k: 'fade', d: 0.5 + i * 0.3 + n * 0.07 });
    b += txt(cx, 316, label, { size: 14, fill: T.sub, anchor: 'middle' });
  });
  return build(W, H, T, b, { title: 'GitHub stats' });
}

async function languages(T) {
  const W = 630, H = 340;
  let b = frame(W, H, T) + txt(36, 44, '~/languages', { size: 18, w: 700 }) + sampleTag(T, W - 36, 44);
  const total = LANGS.reduce((s, l) => s + l.size, 0);
  let top = LANGS.slice(0, 5).map((l) => ({ name: l.name, size: l.size }));
  const rest = LANGS.slice(5).reduce((s, l) => s + l.size, 0);
  if (rest > 0) top.push({ name: 'Other', size: rest });
  const raw = top.map((l) => (l.size / total) * 100);
  const pct = raw.map(Math.floor);
  let left = 100 - pct.reduce((a, c) => a + c, 0);
  raw.map((v, i) => [v - Math.floor(v), i]).sort((a, c) => c[0] - a[0]).forEach(([, i]) => { if (left > 0) { pct[i]++; left--; } });
  const shades = [7, 5, 4, 3, 2, 1];
  const colors = top.map((l, i) => (l.name === 'Other' ? T.stops[1] : shade7(T, shades[i])));
  let idx = 0;
  top.forEach((l, li) => { for (let k = 0; k < pct[li]; k++, idx++) {
    const r = Math.floor(idx / 10), c = idx % 10;
    b += `<rect ${A('pop', 0.3 + idx * 0.03)} x="${36 + c * 25}" y="${66 + r * 25}" width="21" height="21" rx="4" fill="${colors[li]}"/>`;
  } });
  top.forEach((l, i) => {
    const y = 96 + i * 38, d = 0.6 + i * 0.4;
    b += `<rect ${A('pop', d)} x="320" y="${y - 13}" width="15" height="15" rx="3" fill="${colors[i]}"/>`;
    b += txt(346, y, clip(l.name, 15), { size: 16, k: 'fade', d });
    b += txt(W - 36, y, pct[i] + '%', { size: 16, w: 700, anchor: 'end', k: 'fade', d });
  });
  return build(W, H, T, b, { title: 'Language breakdown' });
}

async function streak(T) {
  const W = 1280, H = 300, x0 = 40, y0 = 96, P = 15;
  let b = frame(W, H, T) + txt(40, 44, '~/contributions', { size: 18, w: 700 }) + txt(x0 + 53 * P - 3, 44, 'last 12 months', { size: 14, fill: T.sub, anchor: 'end' }) + sampleTag(T, W - 40, 44);
  let lastM = -1;
  weeks.forEach((col, w) => {
    const first = col.find(Boolean);
    if (first) { const m = Number(first.date.slice(5, 7)), dd = Number(first.date.slice(8, 10)); if (dd <= 7 && m !== lastM) { lastM = m; b += txt(x0 + w * P, 84, new Date(first.date + 'T00:00:00Z').toLocaleDateString('en-US', { month: 'short', timeZone: 'UTC' }), { size: 11, fill: T.sub }); } }
  });
  const best = winS.best && winS.best.e - winS.best.s >= 1 ? winS.best : null;
  const inBest = new Map();
  if (best) { const step = Math.min(0.12, 3.4 / (best.e - best.s + 1)); for (let i = best.s; i <= best.e; i++) inBest.set(windowDays[i].date, 2.4 + (i - best.s) * step); }
  weeks.forEach((col, w) => col.forEach((d, r) => {
    if (!d) return;
    const x = x0 + w * P, y = y0 + r * P, lv = level(d.count);
    if (inBest.has(d.date)) b += `<rect class="a ring" style="animation-delay:${inBest.get(d.date).toFixed(2)}s" x="${x}" y="${y}" width="12" height="12" rx="2.5" fill="${T.stops[Math.max(lv, 3)]}" stroke="${T.text}" stroke-width="1.6"/>`;
    else b += `<rect ${A('pop', w * 0.035)} x="${x}" y="${y}" width="12" height="12" rx="2.5" fill="${T.stops[lv]}"/>`;
  }));
  const ly = y0 + 7 * P + 28;
  b += txt(x0, ly + 10, 'Less', { size: 12, fill: T.sub });
  for (let i = 0; i < 5; i++) b += `<rect x="${x0 + 42 + i * 17}" y="${ly}" width="12" height="12" rx="2.5" fill="${T.stops[i]}"/>`;
  b += txt(x0 + 42 + 5 * 17 + 4, ly + 10, 'More', { size: 12, fill: T.sub });
  b += `<rect x="${x0 + 250}" y="${ly}" width="12" height="12" rx="2.5" fill="${T.stops[3]}" stroke="${T.text}" stroke-width="1.6"/>`;
  b += txt(x0 + 270, ly + 10, 'longest streak', { size: 12, fill: T.sub });
  const rows = [
    [STATS.total.toLocaleString('en-US'), 'Total contributions', `${fmtDate(allDays[0]?.date ?? windowDays[0].date)} - Present`],
    [String(allS.current ? allS.current.e - allS.current.s + 1 : 0), 'Current streak', allS.current ? `${fmtDate(allDays[allS.current.s].date)} - ${fmtDate(allDays[allS.current.e].date)}` : 'No active streak'],
    [String(allS.best ? allS.best.e - allS.best.s + 1 : 0), 'Longest streak', allS.best ? `${fmtDate(allDays[allS.best.s].date)} - ${fmtDate(allDays[allS.best.e].date)}` : '-'],
  ];
  b += `<rect x="878" y="70" width="1" height="204" fill="${T.border}"/>`;
  rows.forEach(([v, l, dt], i) => {
    const y = 106 + i * 72, d = 0.6 + i * 0.5;
    b += txt(906, y, v, { size: 34, w: 700, fill: i === 2 ? T.stops[3] : 'currentColor', k: 'fade', d });
    b += txt(906, y + 22, l, { size: 14, k: 'fade', d });
    b += txt(906, y + 40, dt, { size: 12, fill: T.sub, k: 'fade', d });
  });
  return build(W, H, T, b, { title: 'Contribution graph and streaks' });
}

async function projectsHead(T) {
  const W = 1280, H = 104;
  let b = frame(W, H, T) + txt(40, 54, 'Selected work', { size: 30, w: 700 }) + txt(40, 82, 'ls ~/projects', { size: 15, fill: T.sub });
  const rng = rngFor(21);
  for (let r = 0; r < 3; r++) for (let c = 0; c < 26; c++) {
    const lv = Math.floor(rng() ** 1.6 * 5);
    b += `<rect ${A('pop', 0.2 + c * 0.1)} x="${W - 40 - 26 * 15 + c * 15 + 3}" y="${28 + r * 15}" width="12" height="12" rx="2.5" fill="${T.stops[lv]}"/>`;
  }
  return build(W, H, T, b, { title: 'Projects' });
}

const LANGCOL = { Python: 4, Java: 3, JavaScript: 2, C: 1 };
async function project(T, p, idx) {
  const W = 630, H = 200;
  let b = frame(W, H, T) + txt(36, 54, clip(p.name, 36), { size: 22, w: 700, k: 'fade', d: 0.2 });
  const rng = rngFor(hash7(p.name).charCodeAt(0) * 97 + idx);
  for (let r = 0; r < 3; r++) for (let c = 0; c < 5; c++)
    b += `<rect ${A('pop', 0.3 + (c + r) * 0.12)} x="${W - 36 - 5 * 14 + c * 14}" y="${30 + r * 14}" width="11" height="11" rx="2.5" fill="${T.stops[Math.floor(rng() * 5)]}"/>`;
  wrap(p.desc, 60).slice(0, 3).forEach((l, i) => { b += txt(36, 92 + i * 23, l, { size: 15, fill: T.sub, k: 'fade', d: 0.5 + i * 0.2 }); });
  b += `<rect ${A('pop', 1.2)} x="36" y="150" width="13" height="13" rx="3" fill="${T.stops[LANGCOL[p.lang] ?? 3]}"/>`;
  b += txt(58, 162, p.lang, { size: 14, k: 'fade', d: 1.2 });
  let x = 58 + p.lang.length * 8.4 + 28;
  p.tags.forEach((t, i) => {
    const w = t.length * 8.4 + 22;
    b += `<g ${A('fade', 1.4 + i * 0.2)}><rect x="${x}" y="143" width="${w}" height="26" rx="13" fill="${T.tile}" stroke="${T.border}"/>${txt(x + w / 2, 161, t, { size: 13, anchor: 'middle', fill: T.stops[3] })}</g>`;
    x += w + 8;
  });
  return build(W, H, T, b, { title: `Project: ${p.name}` });
}

const liveLinks = cfg.links.filter((l) => !/YOUR-/.test(l.url));
async function linkBtn(T, l) {
  const W = 300, H = 76;
  let b = frame(W, H, T);
  b += `<g ${A('pop', 0.3)}>${icon(l.slug, 30, 24, 28, T.stops[3], l.short || '</>')}</g>`;
  b += txt(78, 45, l.label, { size: 19, w: 700, k: 'fade', d: 0.5 });
  return build(W, H, T, b, { title: l.label });
}

async function footer(T) {
  const W = 1280, H = 160;
  let b = frame(W, H, T) + dots(T) + txt(112, 39, 'zsh', { size: 15, fill: T.sub });
  b += txt(40, 82, '$ git push origin main', { size: 20, w: 700 });
  b += `<rect ${A('cover', 0.3)} opacity="0" x="36" y="60" width="340" height="30" fill="${T.card}"/>`;
  for (let i = 0; i < 62; i++) b += `<rect ${A('pop', 1.4 + i * 0.035)} x="${40 + i * 18}" y="102" width="14" height="14" rx="3" fill="${T.stops[i < 46 ? 3 : 4]}"/>`;
  b += txt(W - 40, 114, '100%', { size: 16, w: 700, anchor: 'end', k: 'fade', d: 3.7 });
  b += txt(40, 144, 'Everything up-to-date', { size: 16, fill: T.stops[3], k: 'fade', d: 3.6 });
  return build(W, H, T, b, { title: 'git push origin main: Everything up-to-date' });
}


async function manifest(T) {
  const m = cfg.manifest, W = 1280, H = 340;
  let b = frame(W, H, T);
  b += `<defs><linearGradient id="ab" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${T.stops[3]}"/><stop offset="1" stop-color="${T.stops[4]}"/></linearGradient></defs>`;
  b += `<rect ${A('grow', 0.1)} x="26" y="40" width="4" height="${H - 80}" rx="2" fill="url(#ab)"/>`;
  b += txt(56, 62, m.label, { size: 13, w: 700, fill: T.stops[3], ls: 2, k: 'fade', d: 0.2 });
  b += txt(W - 56, 62, 'PROFILE.MANIFEST', { size: 12, fill: T.sub, anchor: 'end', ls: 2 });
  b += txt(56, 118, m.headline, { size: 46, w: 700, k: 'fade', d: 0.4 });
  let x = 56;
  const cw = 16 * 0.6;
  b += txt(x, 156, cfg.name, { size: 16, w: 700, k: 'fade', d: 0.8 }); x += (cfg.name.length + 3) * cw;
  m.tags.forEach((t, i) => {
    b += txt(x, 156, t, { size: 16, fill: T.stops[i % 2 ? 4 : 3], k: 'fade', d: 0.9 + i * 0.15 }); x += t.length * cw;
    if (i < m.tags.length - 1) { b += txt(x + cw, 156, '|', { size: 16, fill: T.sub }); x += 3 * cw; }
  });
  b += txt(56, 208, m.lead, { size: 18, w: 700, k: 'fade', d: 1.4 });
  wrap(m.para, 78).slice(0, 3).forEach((l, i) => { b += txt(56, 238 + i * 24, l, { size: 15, fill: T.sub, k: 'fade', d: 1.6 + i * 0.2 }); });
  b += txt(56, H - 28, m.footer, { size: 11, fill: T.sub, ls: 2 });
  b += `<rect ${A('fade', 1.2)} x="880" y="96" width="360" height="200" rx="12" fill="${T.tile}" stroke="${T.border}"/>`;
  b += txt(904, 128, '// FOCUS AREAS', { size: 12, w: 700, fill: T.stops[3], ls: 2, k: 'fade', d: 1.4 });
  m.focus.slice(0, 5).forEach((f, i, a) => { b += txt(904, 162 + i * 28, '> ' + clip(f, 32), { size: 14, w: i === a.length - 1 ? 700 : 400, fill: i === a.length - 1 ? T.stops[3] : 'currentColor', k: 'fade', d: 1.6 + i * 0.25 }); });
  return build(W, H, T, b, { title: 'Digital identity' });
}

async function radar(T) {
  const W = 630, H = 340, cx = 315, cy = 188, R = 98, ax = cfg.radar, n = ax.length;
  const pt = (i, f) => [cx + Math.sin((2 * Math.PI * i) / n) * R * f, cy - Math.cos((2 * Math.PI * i) / n) * R * f];
  const poly = (f) => ax.map((_, i) => pt(i, f).map((v) => v.toFixed(1)).join(',')).join(' ');
  let b = frame(W, H, T) + txt(36, 44, '~/skill-radar', { size: 18, w: 700 }) + txt(W - 36, 44, 'self-rated', { size: 11, fill: T.sub, anchor: 'end' });
  [0.25, 0.5, 0.75, 1].forEach((f) => { b += `<polygon points="${poly(f)}" fill="${f === 1 ? T.tile : 'none'}" stroke="${T.border}" stroke-width="1"/>`; });
  ax.forEach((_, i) => { const [x, y] = pt(i, 1); b += `<line x1="${cx}" y1="${cy}" x2="${x.toFixed(1)}" y2="${y.toFixed(1)}" stroke="${T.border}"/>`; });
  const dp = ax.map((a, i) => pt(i, a.value / 100).map((v) => v.toFixed(1)).join(',')).join(' ');
  b += `<polygon class="a pop" style="animation-delay:.6s;transform-box:view-box;transform-origin:${cx}px ${cy}px" points="${dp}" fill="${T.stops[3]}" fill-opacity=".3" stroke="${T.stops[3]}" stroke-width="2" stroke-linejoin="round"/>`;
  ax.forEach((a, i) => {
    const [x, y] = pt(i, a.value / 100), [lx, ly] = pt(i, 1.22), s = Math.sin((2 * Math.PI * i) / n);
    b += `<circle ${A('pop', 1 + i * 0.12)} cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="4.5" fill="${T.stops[4]}"/>`;
    b += txt(lx.toFixed(1), (ly + 4).toFixed(1), a.label, { size: 12, anchor: s > 0.3 ? 'start' : s < -0.3 ? 'end' : 'middle', fill: T.sub, k: 'fade', d: 1 + i * 0.12 });
  });
  return build(W, H, T, b, { title: 'Skill radar' });
}

async function exploring(T) {
  const W = 630, H = 340;
  let b = frame(W, H, T) + txt(36, 44, '~/currently-exploring', { size: 18, w: 700 });
  cfg.exploring.slice(0, 5).forEach((it, i) => {
    const y = 96 + i * 46, d = 0.4 + i * 0.35, next = it.status === 'next';
    b += `<rect ${A('pop', d)} x="36" y="${y - 12}" width="12" height="12" rx="3" fill="${next ? T.stops[1] : T.stops[3]}"/>`;
    b += txt(62, y, it.name, { size: 16, k: 'fade', d });
    const w = it.status.length * 8.4 + 24;
    b += `<g ${A('fade', d)}><rect x="${W - 36 - w}" y="${y - 19}" width="${w}" height="26" rx="13" fill="${next ? 'none' : T.tile}" stroke="${next ? T.sub : T.border}"/>${txt(W - 36 - w / 2, y - 2, it.status, { size: 12, anchor: 'middle', fill: next ? T.sub : T.stops[3] })}</g>`;
  });
  return build(W, H, T, b, { title: 'Currently exploring' });
}

async function isoCal(T) {
  const W = 1280, H = 470, s = 11, k = 0.866, ox = 40 + 6 * k * s, oy = 150;
  const P = (c, r, h = 0) => [ox + (c - r) * k * s, oy + (c + r) * 0.5 * s - h];
  const pts = (cs, h) => cs.map(([c, r]) => P(c, r, h).map((v) => v.toFixed(1)).join(',')).join(' ');
  const maxC = Math.max(1, ...windowDays.map((d) => d.count));
  const cells = [];
  weeks.forEach((col, c) => col.forEach((d, r) => { if (d) cells.push({ c, r, d }); }));
  cells.sort((a, z) => a.c + a.r - (z.c + z.r) || a.r - z.r);
  let b = frame(W, H, T) + txt(40, 44, '~/contribution-calendar', { size: 18, w: 700 }) + sampleTag(T, W - 40, 44);
  const g = 0.12;
  for (const { c, r, d } of cells) {
    const h = d.count > 0 ? 6 + 78 * Math.sqrt(d.count / maxC) : 1.6;
    const base = T.stops[level(d.count)];
    const co = [[c + g, r + g], [c + 1 - g, r + g], [c + 1 - g, r + 1 - g], [c + g, r + 1 - g]];
    const faces = `<polygon points="${pts([co[1], co[2]], 0)} ${pts([co[2], co[1]], h)}" fill="${lerpHex(base, '#000000', 0.22)}"/>`
      + `<polygon points="${pts([co[2], co[3]], 0)} ${pts([co[3], co[2]], h)}" fill="${lerpHex(base, '#000000', 0.4)}"/>`
      + `<polygon points="${pts(co, h)}" fill="${base}"/>`;
    b += d.count > 0 ? `<g ${A('rise', c * 0.05)}>${faces}</g>` : faces;
  }
  const total = windowDays.reduce((a, d) => a + d.count, 0);
  const days = (n) => `${n} ${n === 1 ? 'day' : 'days'}`;
  const blocks = [
    ['// COMMIT STREAKS', [['Best streak', days(allS.best ? allS.best.e - allS.best.s + 1 : 0)], ['Current streak', days(allS.current ? allS.current.e - allS.current.s + 1 : 0)]]],
    ['// COMMITS PER DAY', [['Highest in a day', String(maxC)], ['Average per day', (total / windowDays.length).toFixed(2)]]],
    ['// LAST 12 MONTHS', [['Contributions', total.toLocaleString('en-US')], ['Active days', String(windowDays.filter((d) => d.count > 0).length)]]],
  ];
  b += `<rect x="868" y="70" width="1" height="${H - 110}" fill="${T.border}"/>`;
  blocks.forEach(([hd, rows], bi) => {
    const y0 = 104 + bi * 122, d = 0.8 + bi * 0.5;
    b += txt(900, y0, hd, { size: 12, w: 700, fill: T.stops[3], ls: 2, k: 'fade', d });
    rows.forEach(([l, v], li) => {
      b += txt(900, y0 + 38 + li * 36, l, { size: 14, fill: T.sub, k: 'fade', d });
      b += txt(W - 40, y0 + 38 + li * 36, v, { size: 22, w: 700, anchor: 'end', k: 'fade', d });
    });
  });
  return build(W, H, T, b, { title: 'Isometric contribution calendar' });
}

async function divider(T) {
  const W = 1280, H = 48;
  let b = `<rect ${A('fade', 0.2)} x="40" y="23" width="${W / 2 - 120}" height="2" rx="1" fill="${T.stops[2]}" opacity=".5"/><rect ${A('fade', 0.2)} x="${W / 2 + 80}" y="23" width="${W / 2 - 120}" height="2" rx="1" fill="${T.stops[2]}" opacity=".5"/>`;
  b += `<rect x="${W / 2 - 60}" y="9" width="120" height="30" rx="15" fill="${T.tile}" stroke="${T.border}"/>`;
  b += txt(W / 2 - 34, 29, '//', { size: 13, fill: T.sub, anchor: 'middle' }) + txt(W / 2 + 34, 29, '//', { size: 13, fill: T.sub, anchor: 'middle' });
  b += `<polygon ${A('pop', 0.5)} points="${W / 2},18 ${W / 2 + 6},24 ${W / 2},30 ${W / 2 - 6},24" fill="${T.stops[3]}"/>`;
  return build(W, H, T, b, { title: 'Section divider' });
}

// ---------- write ----------
const jobs = [];
for (const mode of ['light', 'dark']) {
  const T = THEMES[mode];
  const w = (name, p) => jobs.push(p.then((s) => fs.writeFileSync(path.join(OUT, `${name}-${mode}.svg`), s)));
  w('header', header(T, mode)); w('manifest', manifest(T)); w('radar', radar(T)); w('exploring', exploring(T)); w('isocal', isoCal(T)); w('divider', divider(T)); w('about', about(T)); w('stack', stack(T)); w('stats', stats(T)); w('languages', languages(T));
  w('streak', streak(T)); w('projects-head', projectsHead(T)); w('footer', footer(T));
  cfg.projects.slice(0, 4).forEach((p, i) => w(`project-${i + 1}`, project(T, p, i)));
  liveLinks.forEach((l, i) => w(`link-${i + 1}`, linkBtn(T, l)));
}
await Promise.all(jobs);

// README
const pic = (name, alt, width, link) => {
  const p = `<picture><source media="(prefers-color-scheme: dark)" srcset="profile/cards/${name}-dark.svg"><img src="profile/cards/${name}-light.svg" alt="${e(alt)}" width="${width}"></picture>`;
  return link ? `<a href="${e(link)}">${p}</a>` : p;
};
const lw = Math.floor(94 / Math.max(liveLinks.length, 1));
const readme = `<div align="center">

${pic('header', `${cfg.name}, ${cfg.role}`, '100%')}

${pic('about', 'About: recent work as a git log', '100%')}

${pic('divider', 'Divider', '100%')}

${pic('manifest', 'Digital identity', '100%')}

${pic('stack', 'Tech stack', '100%')}

${pic('radar', 'Skill radar', '49%')}
${pic('exploring', 'Currently exploring', '49%')}

${pic('divider', 'Divider', '100%')}

${pic('stats', 'GitHub stats as towers of blocks', '49%')}
${pic('languages', 'Language breakdown, one square per percent', '49%')}

${pic('isocal', 'Isometric 3D contribution calendar with streak stats', '100%')}

${pic('projects-head', 'Selected work', '100%')}

${cfg.projects.slice(0, 4).map((p, i) => pic(`project-${i + 1}`, `${p.name}: ${p.desc}`, '49%', p.url)).reduce((acc, s, i) => acc + s + (i % 2 ? '\n\n' : '\n'), '')}${liveLinks.map((l, i) => pic(`link-${i + 1}`, l.label, `${lw}%`, l.url)).join('\n')}

${pic('footer', 'git push origin main: Everything up-to-date', '100%')}

</div>
`;
fs.writeFileSync(path.join(REPO, 'README.md'), readme);

// local preview page (not committed)
const prev = (mode) => `<div class="p ${mode}"><h3>${mode}</h3><div class="r">${fs.readdirSync(OUT).filter((f) => f.endsWith(`-${mode}.svg`)).sort().map((f) => `<img src="cards/${f}" style="width:${/^(stats|languages|project-\d)/.test(f) ? '49%' : /^link/.test(f) ? '23%' : '100%'}">`).join('')}</div></div>`;
fs.writeFileSync(path.join(ROOT, 'preview.html'), `<!doctype html><meta charset="utf-8"><title>Preview</title><style>body{margin:0;display:flex;gap:24px;flex-wrap:wrap;padding:24px;font:14px sans-serif}.p{width:830px;padding:20px;box-sizing:border-box;border-radius:8px}.p h3{margin:0 0 12px}.dark{background:#0d1117;color:#fff}.light{background:#fff;color:#000}.r{display:flex;flex-wrap:wrap;gap:8px 1%;justify-content:center}img{display:block}</style>${prev('dark')}${prev('light')}`);

console.log(`Rendered ${jobs.length} cards${SAMPLE ? ' (sample data)' : ''}.`);
if (missingIcons.length) console.log('No simple-icons logo for:', [...new Set(missingIcons)].join(', '));
