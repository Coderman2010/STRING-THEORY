# STRING THEORY

Ethan Rodrigues' guitar archive: a small static website for listening to recordings and arrangements.
Plain HTML, CSS and JavaScript. No framework, no backend, no accounts, no database.

Live site: https://ethanstrums.netlify.app

## Project structure

```
index.html            page markup and CSS
app.js                all site behaviour (player, list, routing, 3D guitar, gallery)
build-songs.mjs       build step: reads music/, artwork/ and about/ and writes songs.js
songs.js              GENERATED on every build (git-ignored, never edit by hand)
music/                your recordings (originals, never modified by the site or the build)
artwork/              optional cover images, one per song
about/                photos for the About section (1.jpg, 2.jpg, ...)
assets/               site-owned images (fallback cover art)
vendor/               three.js r128, self-hosted (MIT licence)
favicon.svg, apple-touch-icon.png, og.jpg   icons and link-preview image
sitemap.xml, robots.txt                     search-engine files
netlify.toml          Netlify build command and security/cache headers
tests/                automated tests (dev only)
```

## Adding a song

1. Name the file `Title - Artist - Category.mp3` and put it in `music/`.
2. Commit and push. Netlify rebuilds and the song appears everywhere (list, filters, cards, player, track page).

### Naming convention

| Part | Meaning | If missing |
| --- | --- | --- |
| `Title` | song name | required |
| `Artist` | original artist | `Unknown` |
| `Category` | filter button, e.g. Fingerstyle, Lead, Chords | `Other` |
| `- New` (4th part) | shows an orange "NEW HIT" badge | no badge |

Examples: `Blackbird - The Beatles - Fingerstyle.mp3`, `Despacito - Luis Fonsi - Lead - New.mp3`.
Allowed extensions: `.mp3 .m4a .wav .ogg .flac .aac`. Files starting with a dot are ignored.
Separator is space, hyphen, space. Songs are listed alphabetically by file name.

**Cover art (optional):** put an image with the same name in `artwork/` (`.jpg`, `.jpeg`, `.png` or `.webp`).
Without one, a local fallback image is shown.

**About photos:** drop images into `about/`; they are used in numeric order (`1.jpg`, `2.jpg`, `10.jpg`).

GitHub's browser upload allows files up to 25 MB each; larger files need `git` (hard limit 100 MB).

## Run locally

```
node build-songs.mjs      # creates songs.js from music/
node tests/serve.mjs .    # open http://127.0.0.1:8080
```
Opening `index.html` directly works too, but audio checks and headers behave like production only through the server.

## Deploy with Netlify

1. Push this repository to GitHub.
2. In Netlify: **Add new site > Import an existing project**, choose the repository.
3. Settings are read from `netlify.toml` (build command `node build-songs.mjs`, publish directory `.`). Leave the rest empty.
4. After each deploy, open the deploy log and look for `songs.js written: N song(s)`.

**Manual steps in the Netlify/GitHub dashboards (cannot be done from the code):**
- If your site address is not `ethanstrums.netlify.app`, update it in `index.html` (canonical, `og:url`, `og:image`, `twitter:image`), `sitemap.xml` and `robots.txt`.
- Check link previews after deploying with Facebook Sharing Debugger, opengraph.xyz or by messaging the link to yourself. Chat apps cache old previews.
- Security headers are in `netlify.toml`; confirm them in the browser dev tools (Network tab, response headers) or at securityheaders.com.

## Tests

```
npm install --prefix tests      # once; dev-only (puppeteer-core, optional bundled Chromium)
npm test                        # build + unit tests + browser smoke tests
npm run test:unit               # no dependencies needed
```
Set `CHROME_PATH` to use your own Chrome/Chromium instead of the bundled one. Run `npm test` before pushing.
Netlify only installs the root `package.json`, which has no dependencies, so tests never slow down a deploy.

## Notes

- The player uses a real `<audio>` element. Audio starts only after a click or tap.
- Reduced-motion settings are respected. The 3D guitar can also be played with the keyboard (Tab to the hidden "Play a guitar note" button).
- Third-party requests: only Google Fonts. Everything else is served from this site.
- Original recordings are never re-encoded. If page loading feels slow, compress copies yourself and keep the originals elsewhere.
