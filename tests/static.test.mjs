// Static checks on the repository files (no dependencies, no browser).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { parseHeaders } from './serve.mjs';

const root = path.resolve(import.meta.dirname, '..'), read = f => fs.readFileSync(path.join(root, f), 'utf8'), html = read('index.html');

test('SEO and sharing metadata', () => {
  for (const re of [/<title>[^<]+<\/title>/, /name="description"/, /rel="canonical"/, /rel="icon"/, /apple-touch-icon/, /name="robots"/, /og:title/, /og:description/, /og:image" content="https:\/\//, /twitter:card/, /twitter:image/])
    assert.match(html, re, String(re));
});
test('files referenced by the page exist', () => {
  for (const m of html.matchAll(/(?:src|href)="([^":#]+)"/g)) if (!/^(songs\.js)$/.test(m[1]) && !m[1].startsWith('//')) assert.ok(fs.existsSync(path.join(root, m[1])), `missing ${m[1]}`);
  for (const f of ['sitemap.xml', 'robots.txt', 'README.md', '.gitignore', 'og.jpg', 'vendor/three-0.128.0.min.js']) assert.ok(fs.existsSync(path.join(root, f)), f);
});
test('no random external image fallbacks and no third-party scripts', () => {
  const js = read('app.js');
  assert.doesNotMatch(html + js, /picsum|cdnjs|unpkg|jsdelivr/);
  assert.doesNotMatch(html, /<script>[^<]/, 'inline scripts would require unsafe-inline in the CSP');
});
test('Netlify security headers and CSP', () => {
  const all = Object.assign({}, ...parseHeaders(read('netlify.toml')).filter(r => r.rule === '/*').map(r => r.values));
  for (const h of ['X-Content-Type-Options', 'X-Frame-Options', 'Referrer-Policy', 'Permissions-Policy', 'Content-Security-Policy']) assert.ok(all[h], h);
  const scriptSrc = /script-src([^;]*)/.exec(all['Content-Security-Policy'])[1].trim();
  assert.equal(scriptSrc, "'self'", 'scripts only from this site, no unsafe-inline');
  assert.match(read('netlify.toml'), /command = "node build-songs.mjs"/);
});
test('sitemap and robots use the canonical domain', () => {
  const canon = /rel="canonical" href="([^"]+)"/.exec(html)[1];
  assert.ok(read('sitemap.xml').includes(canon)); assert.ok(read('robots.txt').includes(canon + 'sitemap.xml'));
});
