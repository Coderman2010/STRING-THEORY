// Browser smoke tests. Builds a throw-away copy of the site with generated WAV recordings
// (including a deleted file, a missing cover and malicious file names) and drives it in headless Chrome.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { serve } from './serve.mjs';

const ROOT = path.resolve(import.meta.dirname, '..'), sleep = ms => new Promise(r => setTimeout(r, ms));
let browser, server, dir;

function wav(file, sec = 3) {
  const sr = 8000, n = sr * sec, b = Buffer.alloc(44 + n * 2);
  b.write('RIFF', 0); b.writeUInt32LE(36 + n * 2, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22);
  b.writeUInt32LE(sr, 24); b.writeUInt32LE(sr * 2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(n * 2, 40);
  for (let i = 0; i < n; i++) b.writeInt16LE(Math.round(Math.sin(i * .05) * 8000), 44 + i * 2);
  fs.writeFileSync(file, b);
}
async function launch() {
  const puppeteer = (await import('puppeteer-core')).default;
  const args = ['--no-sandbox', '--autoplay-policy=no-user-gesture-required', '--enable-unsafe-swiftshader'];
  if (process.env.CHROME_PATH) return puppeteer.launch({ executablePath: process.env.CHROME_PATH, headless: true, args });
  const { default: chromium } = await import('@sparticuz/chromium');
  return puppeteer.launch({ args: [...chromium.args, ...args], executablePath: await chromium.executablePath(), headless: true });
}
async function open(opts = {}) {
  const { w = 1440, h = 900, mobile = false, hash = '', reduce = false } = opts, pg = await browser.newPage();
  await pg.setViewport({ width: w, height: h, isMobile: mobile, hasTouch: mobile });
  pg.errs = []; pg.ext = [];
  pg.on('pageerror', e => pg.errs.push(e.message));
  pg.on('console', m => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) pg.errs.push(m.text()); });
  await pg.setRequestInterception(true);
  pg.on('request', r => { const u = r.url(); if (u.startsWith(server.base) || u.startsWith('data:') || u.startsWith('blob:')) return r.continue(); pg.ext.push(u); r.abort(); });
  if (reduce) await pg.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]);
  await pg.goto(server.base + '/' + hash, { waitUntil: 'load' });
  await sleep(2500);
  return pg;
}
const until = async (f, want) => { for (let i = 0; i < 30; i++) { if (await f() === want) return want; await sleep(150); } return f(); };
const count = pg => pg.evaluate(() => document.querySelectorAll('#list .song').length);
const titles = pg => pg.evaluate(() => [...document.querySelectorAll('#list .song .t')].map(e => e.textContent));

before(async () => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'st-site-'));
  for (const f of ['index.html', 'app.js', 'build-songs.mjs', 'netlify.toml', 'favicon.svg', 'about', 'assets', 'vendor']) fs.cpSync(path.join(ROOT, f), path.join(dir, f), { recursive: true });
  fs.mkdirSync(path.join(dir, 'music')); fs.mkdirSync(path.join(dir, 'artwork'));
  for (const n of ['Alpha - Artist One - Fingerstyle', 'Beta - Artist Two - Chords', 'Delta - Ghost - Lead', 'Evil <img src=x onerror=window.__xss=1> - A"B - Lead', "It's Me - O'Neil - Chords", 'Zeta (Live) - Band - Lead']) wav(path.join(dir, 'music', n + '.wav'));
  fs.writeFileSync(path.join(dir, 'artwork', "It's Me - O'Neil - Chords.jpg"), fs.readFileSync(path.join(ROOT, 'about/1.jpg')));
  execFileSync('node', ['build-songs.mjs'], { cwd: dir, stdio: 'pipe' });
  fs.unlinkSync(path.join(dir, 'music', 'Delta - Ghost - Lead.wav'));                       // a song whose file is missing
  fs.writeFileSync(path.join(dir, 'songs.js'), fs.readFileSync(path.join(dir, 'songs.js'), 'utf8').replace(/("title": "Alpha"[\s\S]*?"cover": )""/, '$1"artwork/nope.jpg"'));
  server = await serve(dir, { delay: 120 });
  browser = await launch();
});
after(async () => { await browser?.close(); await server?.close(); });

test('loads with no console errors, CSP violations, failed local assets or third-party calls', async () => {
  const pg = await open(), bad = [];
  pg.on('response', r => { if (r.status() >= 400 && !/nope\.jpg|Delta/.test(r.url())) bad.push(r.url()); });
  await pg.reload({ waitUntil: 'load' }); await sleep(2500);
  assert.deepEqual(pg.errs, []); assert.deepEqual(bad, []);
  assert.deepEqual(pg.ext.filter(u => !/fonts\.(googleapis|gstatic)\.com/.test(u)), []);
  for (let i = 0; i < 40 && await pg.evaluate(() => !!document.getElementById('loader')); i++) await sleep(250);
  assert.ok(await pg.evaluate(() => !document.getElementById('loader')), 'loading screen removed');
  await pg.close();
});
test('search and category filters', async () => {
  const pg = await open({ hash: '#/archive' });
  assert.equal(await until(() => count(pg), 6), 6);
  await pg.type('#q', 'zeta'); assert.equal(await until(() => count(pg), 1), 1);
  await pg.evaluate(() => { q.value = ''; q.dispatchEvent(new Event('input')); document.querySelector('.chip[data-c="Chords"]').click(); });
  assert.equal(await until(() => count(pg), 2), 2); await pg.close();
});
test('availability: concurrent checks, honest labels', async () => {
  const pg = await open(), labels = await pg.evaluate(() => [...document.querySelectorAll('#list .song')].map(e => e.querySelector('.t').textContent.slice(0, 5) + '=' + e.querySelector('.av').textContent.trim()));
  assert.ok(server.maxConcurrent() > 1, 'checks should overlap'); assert.ok(labels.includes('Delta=No audio')); assert.equal(labels.filter(l => l.endsWith('=Audio')).length, 5); await pg.close();
});
test('player controls, routing and refresh on a track URL', async () => {
  const pg = await open(), ev = (f, ...a) => pg.evaluate(f, ...a), click = async s => { await ev(s => document.querySelector(s).click(), s); await sleep(250); };
  await ev(() => document.querySelector('#list .song').click()); await sleep(900);
  assert.ok(await ev(() => !au.paused && au.currentTime > 0), 'row click plays'); assert.equal(await ev(() => location.hash), '');
  await click('#mctl [data-a=pp]'); assert.ok(await ev(() => au.paused));
  await click('#mctl [data-a=loop]'); assert.ok(await ev(() => au.loop)); await click('#mctl [data-a=loop]');
  await click('#mctl [data-a=speed]'); assert.equal(await ev(() => au.playbackRate), 1.25);
  await click('#mctl [data-a=next]'); assert.equal(await ev(() => state.cur), 1); await click('#mctl [data-a=prev]'); await click('#mctl [data-a=prev]'); assert.equal(await ev(() => state.cur), 5, 'previous wraps');
  await ev(() => document.querySelector('#mini .mi').click()); await sleep(400); assert.match(await ev(() => location.hash), /^#\/track\//);
  const id = await ev(() => SONGS[1].id); await ev(h => { location.hash = h; }, '#/track/' + id); await pg.reload({ waitUntil: 'load' }); await sleep(2000);
  assert.equal(await ev(() => document.getElementById('ttitle').textContent), await ev(() => document.getElementById('mt').textContent));
  await click('#mctl [data-a=pp]'); await sleep(900); assert.ok(await ev(() => !au.paused && au.currentTime > 0), 'plays after refresh');
  await click('#mctl [data-a=next]'); assert.equal(await ev(() => document.getElementById('ttitle').textContent), await ev(() => document.getElementById('mt').textContent), 'page follows the bar');
  await ev(() => { location.hash = '#/track/nope'; }); await sleep(300); assert.equal(await ev(() => state.route), 'home'); await pg.close();
});
test('missing audio: message, and playback skips the broken file', async () => {
  const pg = await open(), ev = (f, ...a) => pg.evaluate(f, ...a), di = await ev(() => SONGS.findIndex(s => s.title === 'Delta'));
  await ev(i => { location.hash = '#/track/' + SONGS[i].id; load(i, true); }, di); await sleep(1200);
  assert.match(await ev(() => document.getElementById('tmsg').textContent), /not found|could not|unsupported/i);
  const bi = await ev(() => SONGS.findIndex(s => s.title === 'Beta')); await ev(i => load(i, true), bi); await sleep(900);
  await ev(() => { au.currentTime = au.duration - .4; }); await sleep(3200);
  assert.notEqual(await ev(() => SONGS[state.cur].title), 'Delta'); assert.ok(await ev(() => !au.paused)); await pg.close();
});
test('security and artwork: markup is text, apostrophe covers load, missing covers keep layout, no picsum', async () => {
  const pg = await open(), ev = (f, ...a) => pg.evaluate(f, ...a);
  assert.ok(await ev(() => window.__xss === undefined && !document.querySelector('img[src="x"]')));
  assert.ok((await titles(pg)).some(t => t.includes('<img src=x')), 'shown literally');
  assert.ok(server.log.some(l => /It's Me.*\.jpg/.test(l.url) && l.status === 200), 'apostrophe cover requested and found');
  assert.ok(await ev(() => [...document.querySelectorAll('.c')].every(c => c.offsetWidth === 220 && c.offsetHeight === 220) && document.documentElement.scrollWidth <= innerWidth));
  assert.ok(await ev(() => /cover-fallback\.svg/.test(getComputedStyle([...document.querySelectorAll('.c')].find(c => c.textContent.includes('Alpha')).querySelector('.ph')).backgroundImage)));
  assert.ok(!pg.ext.some(u => /picsum/.test(u))); await pg.close();
});
test('keyboard and screen readers: names, focus rings, guitar button', async () => {
  const pg = await open(), ev = (f, ...a) => pg.evaluate(f, ...a); await ev(() => document.body.focus()); const stops = new Map();
  for (let i = 0; i < 45; i++) { await pg.keyboard.press('Tab'); await sleep(60); const s = await ev(() => { document.getAnimations().forEach(a => { try { a.finish(); } catch {} }); /* let the 0.2s focus transitions complete even on a slow renderer */ const e = document.activeElement, cs = getComputedStyle(e); return { k: e.tagName + '#' + e.id + '.' + String(e.className).split(' ')[0], n: (e.getAttribute('aria-label') || e.textContent || e.title || e.placeholder || (e.labels && e.labels[0] && e.labels[0].textContent) || '').trim(), ring: cs.outlineStyle !== 'none' && parseFloat(cs.outlineWidth) > 0 || /rgb\(217, 255, 0\)/.test(cs.borderBottomColor) }; }); if (!s.k.startsWith('BODY')) stops.set(s.k + s.n, s); }
  assert.ok(stops.size > 15); assert.deepEqual([...stops.values()].filter(s => !s.n).map(s => s.k), []);
  assert.ok([...stops.values()].every(s => s.ring), 'no ring: ' + [...stops.values()].filter(s => !s.ring).map(s => s.k));
  await ev(() => document.getElementById('kb').focus()); await pg.keyboard.press('Enter'); await sleep(300); assert.equal(await ev(() => document.getElementById('note').textContent), 'C');
  assert.ok(await ev(() => document.querySelectorAll('[aria-live]').length >= 2)); await pg.close();
});
test('reduced motion and responsive layouts', async () => {
  const rm = await open({ reduce: true }); assert.deepEqual(rm.errs, []);
  assert.equal(await rm.evaluate(() => getComputedStyle(document.querySelector('.arrow')).animationName), 'none'); await rm.close();
  for (const [w, h, mobile] of [[320, 568, true], [390, 844, true], [768, 1024, true], [1440, 900, false]]) {
    const pg = await open({ w, h, mobile }); await pg.evaluate(() => load(0, false)); await sleep(300);
    const r = await pg.evaluate(() => { const b = document.querySelector(innerWidth <= 820 ? '#mm' : '#mini').getBoundingClientRect(); return { sw: document.documentElement.scrollWidth, iw: innerWidth, fit: b.left >= 0 && b.right <= innerWidth + 1 && b.bottom <= innerHeight + 1 }; });
    assert.ok(r.sw <= r.iw && r.fit, `${w}x${h} ${JSON.stringify(r)}`); assert.deepEqual(pg.errs, []); await pg.close();
  }
});
