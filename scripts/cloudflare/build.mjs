#!/usr/bin/env node
/* Builds exactly what Cloudflare serves: the folder `dist/`.   node scripts/cloudflare/build.mjs [--out dist] [--no-cars]
 *
 * Cloudflare builds from the repo like GitHub Pages does, but GitHub Pages hides files with Jekyll's exclude rules and
 * Cloudflare has no such thing: it uploads whatever is in the output folder. So this script makes that folder, and
 * what goes in it is decided here, in one place:
 *   1. the same files GitHub Pages publishes today (the _config.yml exclude list, applied the way Jekyll applies it, plus
 *      Jekyll's rule that names starting with "." "_" "#" "~" are hidden);
 *   2. minus a few things that must not be on Cloudflare (EXTRA_EXCLUDE below);
 *   3. plus the per-car pages from scripts/build-car-pages.mjs (cars/<REG>/index.html), their sitemap, and _headers.
 * It then checks Cloudflare's limits (25 MiB a file, 20,000 files on the Free plan) and fails the build if either is broken.
 * No network, no secrets.
 */
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const argv = process.argv.slice(2);
const arg = (k, d) => { const i = argv.indexOf('--' + k); return i >= 0 ? argv[i + 1] : d; };
const OUT = path.resolve(ROOT, arg('out', 'dist'));
const MAX_FILE = 25 * 1024 * 1024, MAX_FILES = 20000;

/* Not published on Cloudflare, on top of the GitHub Pages rules. */
const EXTRA_EXCLUDE = [
  'video/premiere.mp4', 'video/sheriff-ep2-tv.mp4',   // 52 MB and 34 MB: over Cloudflare's 25 MiB file limit, kept on GitHub only (Dan, 3 Dec)
  'prework/', 'notes/',                                // working notes, never part of the site
  'swipe-drive/backend/',                              // Supabase functions source, SQL and set-up notes: not website files
  'wrangler.', 'dist/', 'site-cars/', 'out/',          // this build's own files and output
  'CNAME',                                             // GitHub Pages only; the domain is attached in the Cloudflare dashboard
];
const EXTRA_EXCLUDE_GLOBS = ['*.sql', '*.log', '*.patch', '*.mjs', '*.cjs', '*.ts', '*.example'];   // source and dev files; no page loads them (checked)

/* ---- Jekyll's exclude logic (File.fnmatch? on the full path, or a path prefix), so dist matches what Pages serves ---- */
const cfg = fs.readFileSync(path.join(ROOT, '_config.yml'), 'utf8');
const jekyllExclude = (() => {
  const m = /^exclude:\s*\n((?:[ \t]*-[^\n]*\n?|[ \t]*#[^\n]*\n?|\s*\n)*)/m.exec(cfg); if (!m) throw new Error('no exclude: list in _config.yml');
  return m[1].split('\n').map((l) => l.replace(/\s+#.*$/, '').trim()).filter((l) => l.startsWith('-')).map((l) => l.slice(1).trim().replace(/^["']|["']$/g, ''));
})();
const glob = (p) => new RegExp('^' + p.replace(/[.+^${}()|\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\?/g, '.') + '$');
const excluded = (rel, patterns) => patterns.some((p) => glob(p).test(rel) || rel.startsWith(p) || (p.endsWith('/') && rel === p.slice(0, -1)));
const hiddenByName = (rel) => rel.split('/').some((seg) => /^[._#~]/.test(seg));

function walk(dir, rel = '') {
  const out = [];
  for (const e of fs.readdirSync(path.join(dir, rel), { withFileTypes: true })) {
    const r = rel ? rel + '/' + e.name : e.name;
    if (e.name === '.git' || e.name === 'node_modules' || hiddenByName(r) || (!rel && (e.name === 'dist' || e.name === 'site-cars' || e.name.startsWith('dist-')))) continue;
    if (e.isDirectory()) { if (excluded(r + '/', jekyllExclude)) continue; out.push(...walk(dir, r)); }
    else if (e.isFile()) out.push(r);
  }
  return out;
}

/* 1. per-car pages first (they go to site-cars/, then are copied in) */
if (!argv.includes('--no-cars')) execFileSync('node', [path.join(ROOT, 'scripts/build-car-pages.mjs'), '--out', path.join(ROOT, 'site-cars')], { stdio: 'inherit' });

/* 2. the published set */
fs.rmSync(OUT, { recursive: true, force: true });
const keep = [], dropped = [];
for (const rel of walk(ROOT)) {
  if (excluded(rel, jekyllExclude)) continue;                       // what GitHub Pages already hides
  if (excluded(rel, EXTRA_EXCLUDE) || excluded(rel, EXTRA_EXCLUDE_GLOBS)) { dropped.push(rel); continue; }
  keep.push(rel);
}
for (const rel of keep) { const to = path.join(OUT, rel); fs.mkdirSync(path.dirname(to), { recursive: true }); fs.copyFileSync(path.join(ROOT, rel), to); }

/* 3. the car pages, sitemap, headers */
const cars = path.join(ROOT, 'site-cars');
if (fs.existsSync(cars)) fs.cpSync(cars, OUT, { recursive: true });
fs.writeFileSync(path.join(OUT, '_headers'), fs.readFileSync(path.join(ROOT, 'scripts/cloudflare/headers.txt'), 'utf8'));
fs.writeFileSync(path.join(OUT, '_redirects'), fs.readFileSync(path.join(ROOT, 'scripts/cloudflare/redirects.txt'), 'utf8'));

/* 3b. team-board.html without the two held-back episodes (Dan, 7 Dec: "just drop the long videos for now").
 * On GitHub Pages the board keeps its premiere and Episode 2 controls; here the films are not uploaded, so the two control
 * blocks are hidden and the three scene functions stand down (a phone still on the old site can send "premiere"/"episode"
 * to every screen). Every edit must find its marker, or the build fails rather than shipping half-patched controls. */
{
  const tb = path.join(OUT, 'team-board.html');
  if (fs.existsSync(tb)) {
    let h = fs.readFileSync(tb, 'utf8');
    const edit = (re, to, what) => { if (!re.test(h)) { console.error('team-board.html: marker not found for ' + what); process.exit(1); } h = h.replace(re, to); };
    edit(/(\n[ \t]*)(<h2[^>]*>The premiere<\/h2>[\s\S]*?id="prem-stream"[\s\S]*?<\/div>)/, '$1<div hidden data-cf-held="premiere">$2</div>', 'premiere controls');
    edit(/(\n[ \t]*)(<h2[^>]*>The Showroom Sheriff &mdash; Episode 2<\/h2>[\s\S]*?id="feat-play"[\s\S]*?<\/div>)/, '$1<div hidden data-cf-held="episode">$2</div>', 'episode controls');
    for (const fn of ['armPremiere', 'premiereScene', 'episodeScene']) edit(new RegExp('function ' + fn + '\\(\\)\\{'), 'function ' + fn + '(){ if(window.DS_EPISODES_OFF)return false;', fn);
    edit(/<\/head>/i, '<script>window.DS_EPISODES_OFF=true;/* Cloudflare build: premiere and Episode 2 are not on this host */</script>\n</head>', '</head>');
    edit(/fetch\(EPISODE\.src\+'\?_='\+Date\.now\(\), \{method:'HEAD'\}\)/, "(window.DS_EPISODES_OFF?Promise.reject(new Error('held back')):fetch(EPISODE.src+'?_='+Date.now(), {method:'HEAD'}))", 'episode HEAD check');
    fs.writeFileSync(tb, h);
  }
}

/* 3c. the car pages are found (Dan, 7 Dec): their URLs go into sitemap.xml, and stock.html and the Finder link each car
 * that has a page to it (scripts/cloudflare/car-links.js, inlined with the list). Cloudflare build only: GitHub Pages
 * has no car pages, so its sitemap and pages stay as they are. Markers must be found, or the build fails. */
{
  const live = fs.existsSync(path.join(cars, 'cars')) ? fs.readdirSync(path.join(cars, 'cars')).filter((r) => /^[A-Z0-9]+$/.test(r)
    && !/location\.replace\('\/finder\/'\)/.test(fs.readFileSync(path.join(cars, 'cars', r, 'index.html'), 'utf8'))).sort() : [];
  if (live.length) {
    const sm = path.join(OUT, 'sitemap.xml'); let x = fs.readFileSync(sm, 'utf8');
    if (!x.includes('</urlset>')) { console.error('sitemap.xml: no </urlset>'); process.exit(1); }
    const have = new Set([...x.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]));
    const add = live.map((r) => `https://dan-sells.co.uk/cars/${r}/`).filter((u) => !have.has(u));
    x = x.replace('</urlset>', add.map((u) => `  <url>\n    <loc>${u}</loc>\n    <changefreq>daily</changefreq>\n  </url>\n`).join('') + '</urlset>');
    fs.writeFileSync(sm, x);
    const js = fs.readFileSync(path.join(ROOT, 'scripts/cloudflare/car-links.js'), 'utf8');
    const tag = `<script>window.DS_CAR_PAGES=${JSON.stringify(live)};\n${js}</script>\n</body>`;
    for (const f of ['stock.html', 'finder/index.html']) {
      const p = path.join(OUT, f); let h = fs.readFileSync(p, 'utf8');
      if (!/<\/body>/i.test(h)) { console.error(f + ': no </body>'); process.exit(1); }
      const at = h.toLowerCase().lastIndexOf('</body>'); h = h.slice(0, at) + tag + h.slice(at + 7); fs.writeFileSync(p, h);
    }
    console.log(`car pages: ${live.length} in sitemap.xml (+${add.length}), linked from stock.html and the Finder`);
  }
}

/* 4. Cloudflare's limits */
let count = 0, big = [], bytes = 0;
(function sum(d) { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name); if (e.isDirectory()) sum(p); else { count++; const s = fs.statSync(p).size; bytes += s; if (s > MAX_FILE) big.push([p, s]); } } })(OUT);
console.log(`cloudflare build: ${count} files, ${(bytes / 1048576).toFixed(0)} MiB in ${path.relative(ROOT, OUT)}/ (${dropped.length} extra files held back: ${dropped.filter((d) => /\.(mp4)$/.test(d)).length} videos, rest source and notes)`);
if (big.length) { console.error('FILES OVER 25 MiB (Cloudflare would reject the deploy):'); for (const [p, s] of big) console.error('  ' + p + ' ' + (s / 1048576).toFixed(1) + ' MiB'); process.exit(1); }
if (count > MAX_FILES) { console.error(`${count} files is over Cloudflare Free's ${MAX_FILES} limit`); process.exit(1); }
fs.writeFileSync(path.join(OUT, '..', 'dist-manifest.txt'), keep.join('\n') + '\n');
fs.writeFileSync(path.join(OUT, '..', 'dist-held-back.txt'), dropped.join('\n') + '\n');
