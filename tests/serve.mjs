// Tiny static server for local preview and tests. Serves the site like Netlify would:
// supports HEAD and Range requests, and applies the [[headers]] rules from netlify.toml.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.mp3': 'audio/mpeg', '.wav': 'audio/wav', '.m4a': 'audio/mp4', '.xml': 'application/xml', '.txt': 'text/plain' };

export function parseHeaders(toml) {
  return toml.split('[[headers]]').slice(1).map(block => {
    const rule = (/for\s*=\s*"([^"]+)"/.exec(block) || [])[1] || '/*';
    const values = {};
    for (const m of block.matchAll(/^\s*([A-Za-z-]+)\s*=\s*"((?:[^"\\]|\\.)*)"\s*$/gm)) if (m[1] !== 'for') values[m[1]] = m[2];
    return { rule, values };
  });
}
const matches = (rule, url) => rule === '/*' || (rule.endsWith('/*') ? url.startsWith(rule.slice(0, -1)) : url === rule);

export function serve(root, { delay = 0, port = 0 } = {}) {
  const tomlPath = path.join(root, 'netlify.toml');
  const rules = fs.existsSync(tomlPath) ? parseHeaders(fs.readFileSync(tomlPath, 'utf8')) : [];
  const log = []; let active = 0, max = 0;
  const srv = http.createServer(async (req, res) => {
    const url = decodeURIComponent(req.url.split('?')[0]), isMusic = url.startsWith('/music/');
    if (isMusic) { active++; max = Math.max(max, active); }
    res.on('close', () => { if (isMusic) active--; log.push({ method: req.method, url, status: res.statusCode }); });
    if (isMusic && delay) await new Promise(r => setTimeout(r, delay));
    const file = path.join(root, url === '/' ? 'index.html' : url);
    const headers = {};
    for (const r of rules) if (matches(r.rule, url)) Object.assign(headers, r.values);
    if (!file.startsWith(root) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404, headers); return res.end('Not found'); }
    const st = fs.statSync(file), type = MIME[path.extname(file)] || 'application/octet-stream', range = req.headers.range;
    Object.assign(headers, { 'Content-Type': type, 'Accept-Ranges': 'bytes' });
    if (range) {
      const m = /bytes=(\d*)-(\d*)/.exec(range), a = +m[1] || 0, b = m[2] ? +m[2] : st.size - 1;
      res.writeHead(206, { ...headers, 'Content-Range': `bytes ${a}-${b}/${st.size}`, 'Content-Length': b - a + 1 });
      return req.method === 'HEAD' ? res.end() : fs.createReadStream(file, { start: a, end: b }).pipe(res);
    }
    res.writeHead(200, { ...headers, 'Content-Length': st.size });
    return req.method === 'HEAD' ? res.end() : fs.createReadStream(file).pipe(res);
  });
  return new Promise(resolve => srv.listen(port, '127.0.0.1', () => resolve({
    base: `http://127.0.0.1:${srv.address().port}`, log, maxConcurrent: () => max, close: () => new Promise(r => srv.close(r)),
  })));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const root = path.resolve(process.argv[2] || '.');
  serve(root, { port: 8080 }).then(s => console.log(`STRING THEORY preview: ${s.base}  (serving ${root}; run "node build-songs.mjs" first)`));
}
