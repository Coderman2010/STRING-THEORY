// Reads every audio file in /music and writes songs.js. Name files:  Title - Artist - Category.mp3
// Add " - New" at the end of a name to mark it as a new hit:  Title - Artist - Category - New.mp3
// Optional cover: artwork/<same file name>.jpg (or .png/.webp)
import { readdirSync, existsSync, writeFileSync } from 'node:fs';
import { parse } from 'node:path';
const AUDIO = /\.(mp3|m4a|wav|ogg|flac|aac)$/i, IMG = ['jpg', 'jpeg', 'png', 'webp'];
const files = existsSync('music') ? readdirSync('music').filter(f => AUDIO.test(f)).sort((a, b) => a.localeCompare(b)) : [];
const slug = s => s.toLowerCase().normalize('NFKD').replace(/[^\w]+/g, '-').replace(/^-|-$/g, '');
const used = new Set();
const songs = files.map(f => {
  const base = parse(f).name, [title, artist = 'Unknown', category = 'Other', flag = ''] = base.split(' - ').map(x => x.trim());
  let id = slug(title) || 'song', k = 2; const root = id;
  while (used.has(id)) id = root + '-' + k++;
  used.add(id);
  const img = IMG.map(e => `${base}.${e}`).find(n => existsSync('artwork/' + n));
  return { id, title, artist, category, audio: 'music/' + encodeURI(f), cover: img ? 'artwork/' + encodeURI(img) : '', new: /^new$/i.test(flag) };
});
const photos = existsSync('about') ? readdirSync('about').filter(f => /\.(jpe?g|png|webp)$/i.test(f)).sort((a, b) => a.localeCompare(b, undefined, { numeric: true })).map(f => 'about/' + encodeURI(f)) : [];
writeFileSync('songs.js', 'window.SONGS_DATA=' + JSON.stringify(songs, null, 1) + ';\n' + (photos.length ? 'window.ABOUT_PHOTOS=' + JSON.stringify(photos) + ';\n' : ''));
console.log(`songs.js written: ${songs.length} song(s)`);
