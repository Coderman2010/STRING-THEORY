// Unit tests for build-songs.mjs (no dependencies, no browser).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import { execFileSync } from 'node:child_process';

const SCRIPT = path.resolve(import.meta.dirname, '../build-songs.mjs');
function build(files, { about = [], covers = [] } = {}) {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'st-'));
  for (const [dir, list] of [['music', files], ['about', about], ['artwork', covers]]) { if (list.length) fs.mkdirSync(path.join(d, dir)); for (const f of list) fs.writeFileSync(path.join(d, dir, f), 'x'); }
  execFileSync('node', [SCRIPT], { cwd: d, stdio: 'pipe' });
  const ctx = { window: {} }; vm.runInNewContext(fs.readFileSync(path.join(d, 'songs.js'), 'utf8'), ctx);
  return JSON.parse(JSON.stringify(ctx.window)); // plain objects (values from a vm context fail strict deepEqual)
}

test('parses Title - Artist - Category and the New flag', () => {
  const s = build(['A - Me - Lead.mp3', 'B - You - Chords - New.mp3', 'C - Us - Lead - NEW.wav']).SONGS_DATA;
  assert.deepEqual(s.map(x => [x.title, x.artist, x.category, x.new]), [['A', 'Me', 'Lead', false], ['B', 'You', 'Chords', true], ['C', 'Us', 'Lead', true]]);
});
test('defaults, non-audio and hidden files', () => {
  const s = build(['Only Title.mp3', 'notes.txt', '.hidden.mp3']).SONGS_DATA;
  assert.equal(s.length, 1);
  assert.deepEqual([s[0].artist, s[0].category], ['Unknown', 'Other']);
});
test('ids are unique and URL-safe, accents are transliterated', () => {
  const s = build(['Dup - A - Lead.mp3', 'Dup - B - Chords.mp3', 'Señorita - Café - Lead.mp3']).SONGS_DATA;
  assert.equal(new Set(s.map(x => x.id)).size, 3);
  assert.ok(s.every(x => /^[a-z0-9_-]+$/.test(x.id)));
  assert.ok(s.some(x => x.id === 'senorita'));
});
test('audio and cover URLs never contain quotes, parentheses or spaces', () => {
  const s = build(["It's Me - O'Neil - Chords.mp3", 'Live (Take 2) - Band - Lead.mp3'], { covers: ["It's Me - O'Neil - Chords.jpg"] }).SONGS_DATA;
  for (const x of s) assert.doesNotMatch(x.audio + x.cover, /['"() <>]/);
  assert.match(s.find(x => x.title.startsWith("It's")).cover, /^artwork\//);
});
test('markup in file names survives as data (the page escapes it)', () => {
  const s = build(['Evil <img src=x onerror=alert(1)> - A"B - Lead.mp3']).SONGS_DATA;
  assert.ok(s[0].title.includes('<img'));
});
test('about photos sort numerically; no music folder gives an empty list', () => {
  assert.deepEqual(build([], { about: ['10.jpg', '2.jpg', '1.jpg'] }).ABOUT_PHOTOS, ['about/1.jpg', 'about/2.jpg', 'about/10.jpg']);
  assert.deepEqual(build([]).SONGS_DATA, []);
});
