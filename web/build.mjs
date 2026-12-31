#!/usr/bin/env node
// Writes the site into dist/: `npm run build`. The service serves that folder (ASTROFORGE_DEMO_SITE).
//
// - src/ is TypeScript and JavaScript, bundled into one classic script per part (dist/js/): the engine, the chart, the sky, the page;
// - the engine's tables (positions, eclipses, places, time zones) come from the Python engine's own files, so the page and the service
//   compute from the same data;
// - page/ has the page itself, its styles and small scripts, and the four pages about it. Their numbers are filled in from evals/data,
//   so a page can't say what no result file says;
// - public/ is copied: pictures, fonts, India's villages.
import { copyFileSync, cpSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';
import { rolldown } from 'rolldown';
import { minifySync } from 'rolldown/utils';
import { languagesPlugin } from './languages.mjs';
import { numbers } from './numbers.mjs';

const WEB = dirname(fileURLToPath(import.meta.url));
const ROOT = join(WEB, '..');
const DATA = join(ROOT, 'engine', 'src', 'astrology_core', 'data');
const PAGE = join(WEB, 'page');
const SRC = join(WEB, 'src');
const OUT = join(WEB, 'dist');
const read = (...path) => readFileSync(join(...path), 'utf8');
const files = (dir) =>
  readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? files(path) : [path];
  });
const write = (path, body) => {
  mkdirSync(dirname(join(OUT, path)), { recursive: true });
  writeFileSync(join(OUT, path), body);
};

/** blanks and comments weigh a quarter of a script. Names stay as they are: an error message still says where it happened */
const lean = (name, code) => {
  const small = minifySync(name, code, { compress: false, mangle: false, codegen: { removeWhitespace: true } });
  if (small.errors.length) throw new Error(`${name}: ${JSON.stringify(small.errors[0])}`);
  return small.code;
};
const leanCss = (css) => css.replace(/\/\*[^]*?\*\//g, '').replace(/\n\s*/g, '\n');

/** a part of src/ as one classic script: no module, no globals but its own */
async function bundle(entry) {
  const build = await rolldown({ input: join(SRC, entry), logLevel: 'warn', plugins: [languagesPlugin()] });
  const { output } = await build.generate({ format: 'iife', comments: false });
  await build.close();
  return output[0].code;
}
/** a table of the engine as a global of the page */
const table = (file, name, about, rest = '') =>
  `/* ${about}\n   From engine/src/astrology_core/data/${file}. */\nwindow.${name} = ${JSON.stringify(JSON.parse(read(DATA, file)).data)};\n${rest}`;

/** the Indian scripts' fonts (SIL Open Font License), for whoever chooses Hindi, Telugu or another language: package, weights, italic too */
const FONTS = [
  ['tiro-devanagari-sanskrit', [400], true],
  ['noto-sans-devanagari', [400, 500, 600, 700]],
  ['noto-sans-telugu', [400, 500, 600, 700]],
  ['tiro-telugu', [400]],
  ['noto-sans-tamil', [400, 500, 600, 700]],
  ['tiro-tamil', [400]],
  ['noto-sans-malayalam', [400, 500, 600, 700]],
  ['noto-serif-malayalam', [400, 600]],
  ['noto-sans-kannada', [400, 500, 600, 700]],
  ['tiro-kannada', [400]],
  ['noto-sans-gujarati', [400, 500, 600, 700]],
  ['noto-serif-gujarati', [400, 600]],
  ['noto-sans-bengali', [400, 500, 600, 700]],
  ['tiro-bangla', [400]],
  ['tiro-devanagari-marathi', [400]],
  ['eczar', [500, 600]],
  ['rozha-one', [400]],
  ['castoro', [400]],
];
function scriptFonts() {
  const css = ["/* The Indian scripts' fonts, from Fontsource (SIL Open Font License 1.1, /fonts/OFL.txt). */"];
  mkdirSync(join(OUT, 'fonts', 'scripts'), { recursive: true });
  for (const [name, weights, italic] of FONTS) {
    const from = join(WEB, 'node_modules', '@fontsource', name);
    for (const weight of weights)
      for (const style of italic ? ['', '-italic'] : [''])
        css.push(
          read(from, `${weight}${style}.css`).replace(
            /url\(\.\/files\/([a-z0-9-]+\.woff2)\) format\('woff2'\)(, url\([^)]+\) format\('woff'\))?/g,
            (_, font) => {
              copyFileSync(join(from, 'files', font), join(OUT, 'fonts', 'scripts', font));
              return `url(/fonts/scripts/${font}) format('woff2')`;
            },
          ),
        );
  }
  write('fonts/scripts/scripts.css', css.join('\n'));
}

rmSync(OUT, { recursive: true, force: true });
cpSync(join(WEB, 'public'), OUT, { recursive: true });
scriptFonts();

// ---------- the scripts ----------
const pictures = files(join(WEB, 'public', 'pictures')).map((path) => relative(join(WEB, 'public', 'pictures'), path));
write(
  'js/assets.js',
  `window.GG_ASSETS = ${JSON.stringify(Object.fromEntries(pictures.sort().map((name) => [name, `/pictures/${name}`])))};\nwindow.GG_OFFLINE = true;\n`,
);
write(
  'js/place-guess.js',
  table(
    'tz_default_places.json',
    'GG_TZBIG',
    'A first guess at the place before the list of towns is there: time zone → its largest town (GeoNames, CC BY 4.0).',
    // the web fonts load without holding up the first paint: their stylesheet starts as media="print" and is switched on once loaded
    `(function () {
  var link = document.querySelector('link[data-gg-fonts]');
  if (!link) return;
  var on = function () { link.media = 'all'; };
  if (link.sheet) on(); else link.addEventListener('load', on);
})();
`,
  ),
);
write('js/ephemeris.js', table('ephemeris.json', 'GG_EPH', 'Positions 1899 to 2101, computed from NASA/JPL DE440.'));
write('js/eclipses.js', table('eclipses.json', 'GG_ECLIPSES', 'Eclipses 1900 to 2101, computed from NASA/JPL DE440.'));
write(
  'js/tz-history.js',
  table('tzhist.json', 'GG_TZHIST', 'UTC offsets before 1970 for every IANA zone, tzdb 2026a.'),
);
const HERE_NOW = "window.dispatchEvent(new Event('gg-data'));\n"; // the page waits for this event to search or to draw
write(
  'js/places.js',
  table(
    'places.json',
    'GG_CITIES',
    'Towns: GeoNames (CC BY 4.0) and the All India Pincode Directory (GODL-India).',
    HERE_NOW,
  ),
);
const small = (name) =>
  `data:image/jpeg;base64,${readFileSync(join(SRC, 'sky', 'textures', `${name}.jpg`)).toString('base64')}`;
write(
  'js/sky-textures.js',
  '/* Small sky pictures until the large ones are there (Solar System Scope, CC BY 4.0). */\n' +
    `window.GG_SKYTEX = ${JSON.stringify({ mw: small('mw'), moon: small('moon') })};\n${HERE_NOW}`,
);
const { n, n2d, yoga, named } = JSON.parse(read(SRC, 'sky', 'stars-meta.json'));
const packed = readFileSync(join(SRC, 'sky', 'stars.bin'));
if (packed.length !== n * 6) throw new Error(`stars.bin holds ${packed.length / 6} stars, stars-meta.json says ${n}`);
write(
  'js/stars.js',
  '/* Stars to magnitude 8.5: d3-celestial, stars.14.json (BSD-3-Clause, XHIP). */\n' +
    `window.GG_SKY = ${JSON.stringify({ n, n2d, stars: packed.toString('base64'), yoga, named })};\n${HERE_NOW}`,
);
for (const part of ['boot', 'engine', 'astro', 'astro2', 'kit'])
  write(`js/${part}.js`, await bundle(`${part}/index.ts`));
write('js/ui.js', lean('ui.js', await bundle('ui/split/main.js')));

// ---------- the page, and the pages about it ----------
for (const name of readdirSync(PAGE)) {
  if (name.endsWith('.js')) write(`page/${name}`, lean(name, read(PAGE, name)));
  if (name.endsWith('.css')) write(`page/${name}`, leanCss(read(PAGE, name)));
  if (name.endsWith('.png')) write(`page/${name}`, readFileSync(join(PAGE, name)));
}
write('index.html', read(PAGE, 'index.html'));
write('missing.html', read(PAGE, 'missing.html'));
const values = numbers();
const escape = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
const pct = (x) => `${Math.round(x * 1000) / 10}%`;
for (const page of ['about', 'terms', 'privacy', 'credits']) {
  const html = read(PAGE, `${page}.html`).replace(/\{\{(pct:)?([\w.@]+)\}\}/g, (_, percent, key) => {
    if (values[key] === undefined) throw new Error(`${page}.html: no value for ${key}`);
    return escape(percent ? pct(values[key]) : values[key]);
  });
  write(`${page}/index.html`, html);
}
// no search engine; whoever draws the picture for a link that somebody shares may look (they ask this file first)
const MAY_LOOK = [
  'LinkedInBot',
  'Twitterbot',
  'facebookexternalhit',
  'Slackbot',
  'WhatsApp',
  'Discordbot',
  'TelegramBot',
  // An assistant that a person asks to open this link. These index nothing; ClaudeBot, GPTBot and the search engines stay out
  'Claude-User',
  'ChatGPT-User',
  'Perplexity-User',
];
write(
  'robots.txt',
  `${MAY_LOOK.map((bot) => `User-agent: ${bot}\n`).join('')}Allow: /\n\nUser-agent: *\nDisallow: /\n`,
);

// ---------- a gzip copy beside each text, so that none is compressed twice ----------
let bytes = 0;
for (const path of files(OUT)) {
  if (!/\.(js|css|html|json|txt|svg)$/.test(path)) continue;
  const body = readFileSync(path);
  const zipped = gzipSync(body, { level: 9 });
  if (body.length > 1024 && zipped.length < body.length) writeFileSync(`${path}.gz`, zipped);
  bytes += Math.min(body.length, zipped.length);
}
console.log(`dist/ written, ${(bytes / 1e6).toFixed(1)} MB of text compressed`);
