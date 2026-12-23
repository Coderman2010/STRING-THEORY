// Reads every audio file in /music and writes songs.js. Name files:  Title - Artist - Category.mp3
// Add " - New" at the end of a name to mark it as a new hit:  Title - Artist - Category - New.mp3
// Optional cover: artwork/<same file name>.jpg (or .png/.webp)
import { readdirSync, existsSync, writeFileSync, mkdirSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { parse } from 'node:path';
// Percent-encode a file name for use in a URL (also ' ( ) ! * so it can never break out of quotes)
const enc = s => encodeURIComponent(s).replace(/[!'()*]/g, c => '%' + c.charCodeAt(0).toString(16).toUpperCase());
const AUDIO = /\.(mp3|m4a|wav|ogg|flac|aac)$/i, IMG = ['jpg', 'jpeg', 'png', 'webp'];
const files = existsSync('music') ? readdirSync('music').filter(f => !f.startsWith('.') && AUDIO.test(f)).sort((a, b) => a.localeCompare(b)) : [];
const slug = s => s.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[^\w]+/g, '-').replace(/^-|-$/g, '');
// Sound clean-up on COPIES in /mastered. Runs on every build, so new songs get it automatically.
// The originals in /music are only read. If anything fails, the site plays the original.
const SOUND = {
  loudness: -14,  // target in LUFS (Spotify's level; -14 is louder than -18)
  lowCut: 60,     // Hz. Removes rumble and stays below the low E string (82 Hz) and drop D (73 Hz)
  denoise: 6,     // dB of hiss reduction. 0 = off
  reverb: 0.045,  // room level. 0 = off
};
const FFMPEG = await import('ffmpeg-static').then(m => m.default).catch(() => 'ffmpeg');
const ff = args => { const r = spawnSync(FFMPEG, ['-hide_banner', '-nostats', ...args], { encoding: 'utf8', maxBuffer: 1 << 26 }); return r.status === 0 ? r.stderr : null; };
function measure(src, graph) {
  const log = ff(['-i', src, '-filter_complex', `[0:a]${graph},ebur128=peak=true`, '-f', 'null', '-']);
  const sum = (log || '').split('Summary:').slice(1).pop() || ''; // the last summary is the real one; an empty one comes first
  return [Number(sum.match(/I:\s+(\S+) LUFS/)?.[1]), Number(sum.match(/Peak:\s+(\S+) dBFS/)?.[1])];
}
function master(f) {
  if (process.env.SKIP_MASTER) return null; // used by the browser tests
  const src = 'music/' + f, st = 'aformat=channel_layouts=stereo:sample_rates=48000';
  const stats = ff(['-i', src, '-vn', '-af', st + ',astats=measure_perchannel=RMS_level:measure_overall=none', '-f', 'null', '-']);
  const [l, r] = [...(stats || '').matchAll(/RMS level dB: (\S+)/g)].map(m => m[1] === '-inf' ? -120 : Number(m[1]));
  if (!Number.isFinite(l) || !Number.isFinite(r) || Math.max(l, r) < -60) return null;
  let pan;
  if (Math.min(l, r) < -60) { const c = l > r ? 'c0' : 'c1'; pan = `pan=stereo|c0=${c}|c1=${c}`; } // one side silent
  else { const half = Math.max(-6, Math.min(6, (r - l) / 2)); pan = `pan=stereo|c0=${(10 ** (half / 20)).toFixed(4)}*c0|c1=${(10 ** (-half / 20)).toFixed(4)}*c1`; }
  let graph = [st, pan, SOUND.lowCut && `highpass=f=${SOUND.lowCut}`, SOUND.denoise && `afftdn=nr=${SOUND.denoise}:nf=-50:tn=1`].filter(Boolean).join(',');
  // small room: two short bursts of fading noise (left and right) used as the room's echo
  if (SOUND.reverb) graph += `[dry];anoisesrc=r=48000:d=0.7:seed=1:a=0.5,afade=t=out:d=0.7:curve=exp[rl];anoisesrc=r=48000:d=0.7:seed=2:a=0.5,afade=t=out:d=0.7:curve=exp[rr];[rl][rr]join=inputs=2:channel_layout=stereo,adelay=18|18,lowpass=f=6000[ir];[dry]asplit[d1][d2];[d2][ir]afir=dry=10:wet=10,volume=${SOUND.reverb}[wet];[d1][wet]amix=inputs=2:duration=first:normalize=0`;
  const [i, peak] = measure(src, graph);
  if (!Number.isFinite(i) || i < -60) return null;
  // never make the limiter shave more than 10 dB, so very peaky takes stay a bit quieter instead of squashed
  const gain = Math.min(SOUND.loudness - i, -1.5 - (Number.isFinite(peak) ? peak : 0) + 10);
  mkdirSync('mastered', { recursive: true });
  const out = `mastered/${f}.mp3`; // limit at 4x sample rate so peaks between samples are caught too
  return ff(['-y', '-i', src, '-filter_complex', `[0:a]${graph},volume=${gain.toFixed(2)}dB,aresample=192000,alimiter=limit=0.82:level=false:attack=5:release=100,aresample=48000`, '-b:a', '320k', out]) === null ? null : out;
}
// Real photos for songs without their own cover: public-domain (CC0) StockSnap photos found through Openverse.
// Downloaded while Netlify builds. Each song gets a different one.
const WANT_PHOTOS = !!(process.env.NETLIFY || process.env.FETCH_PHOTOS);
const THEMES = ['sunset', 'mountains', 'city night', 'stars'];
async function findPhotos(need) {
  const lists = THEMES.map(() => []);
  for (let page = 1; page <= 3 && lists.flat().length < Math.max(need, 50); page++)
    await Promise.all(THEMES.map(async (q, t) => {
      try {
        const url = 'https://api.openverse.org/v1/images/?' + new URLSearchParams({ q, license: 'cc0', source: 'stocksnap', page_size: '20', page: String(page) });
        const res = await fetch(url, { signal: AbortSignal.timeout(15000) });
        if (!res.ok) return console.log(`photo search "${q}" failed: ${res.status}`);
        lists[t].push(...(await res.json()).results.map(x => x.url));
      } catch (e) { console.log(`photo search "${q}" failed: ${e.message}`); }
    }));
  const mixed = [];
  for (let k = 0; k < Math.max(...lists.map(l => l.length)); k++) for (const l of lists) if (l[k]) mixed.push(l[k]);
  return [...new Set(mixed)];
}
async function download(queue, file) {
  while (queue.length) {
    try {
      const res = await fetch(queue.shift(), { signal: AbortSignal.timeout(15000) });
      if (!res.ok || !/^image\/jpe?g/.test(res.headers.get('content-type') || '')) continue;
      mkdirSync('covers', { recursive: true });
      writeFileSync(file, Buffer.from(await res.arrayBuffer()));
      return file;
    } catch {}
  }
  return '';
}
const used = new Set();
const songs = files.map(f => {
  const base = parse(f).name, [title, artist = 'Unknown', category = 'Other', flag = ''] = base.split(' - ').map(x => x.trim());
  let id = slug(title) || 'song', k = 2; const root = id;
  while (used.has(id)) id = root + '-' + k++;
  used.add(id);
  const img = IMG.map(e => `${base}.${e}`).find(n => existsSync('artwork/' + n));
  return { id, title, artist, category, audio: (master(f) || 'music/' + f).split('/').map(enc).join('/'), cover: img ? 'artwork/' + enc(img) : '', new: /^new$/i.test(flag) };
});
if (WANT_PHOTOS) {
  const bare = songs.filter(s => !s.cover), queue = await findPhotos(bare.length);
  let got = 0;
  for (const s of bare) if ((s.cover = await download(queue, `covers/${s.id}.jpg`))) got++;
  console.log(`photos: ${got} of ${bare.length} song(s)`);
}
const photos = existsSync('about') ? readdirSync('about').filter(f => /\.(jpe?g|png|webp)$/i.test(f)).sort((a, b) => a.localeCompare(b, undefined, { numeric: true })).map(f => 'about/' + enc(f)) : [];
writeFileSync('songs.js', 'window.SONGS_DATA=' + JSON.stringify(songs, null, 1).replace(/</g, '\\u003c') + ';\n' + (photos.length ? 'window.ABOUT_PHOTOS=' + JSON.stringify(photos) + ';\n' : ''));
console.log(`sound: ${songs.filter(s => s.audio.startsWith('mastered/')).length} of ${songs.length} song(s) processed`);
console.log(`songs.js written: ${songs.length} song(s)`);
