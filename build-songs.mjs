// Reads every audio file in /music and writes songs.js. Name files:  Title - Artist - Category.mp3
// Optional cover: artwork/<same file name>.jpg (or .png/.webp)
import { readdirSync, existsSync, writeFileSync } from 'node:fs';
import { parse } from 'node:path';
const AUDIO = /\.(mp3|m4a|wav|ogg|flac|aac)$/i, IMG = ['jpg', 'jpeg', 'png', 'webp'];
const files = existsSync('music') ? readdirSync('music').filter(f => AUDIO.test(f)).sort((a, b) => a.localeCompare(b)) : [];
const slug = s => s.toLowerCase().normalize('NFKD').replace(/[^\w]+/g, '-').replace(/^-|-$/g, '');
const used = new Set();
const songs = files.map(f => {
  const base = parse(f).name, [title, artist = 'Unknown', category = 'Other'] = base.split(' - ').map(x => x.trim());
  let id = slug(title) || 'song', k = 2; const root = id;
  while (used.has(id)) id = root + '-' + k++;
  used.add(id);
  const img = IMG.map(e => `${base}.${e}`).find(n => existsSync('artwork/' + n));
  return { id, title, artist, category, audio: 'music/' + encodeURI(f), cover: img ? 'artwork/' + encodeURI(img) : '' };
});
writeFileSync('songs.js', 'window.SONGS_DATA=' + JSON.stringify(songs, null, 1) + ';\n');
console.log(`songs.js written: ${songs.length} song(s)`);
