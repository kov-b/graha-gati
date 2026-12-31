#!/usr/bin/env node
// Can everybody use the page? Every screen of dist/, in light and dark, on a phone and on a laptop:
//   npm run build && npm run screens                           all of it, three minutes
//   npm run screens -- --size phone --theme dark --only first,ask
// axe-core looks for what a screen reader, a keyboard or weak eyes would stumble over. Beside it: one h1 on each screen, no text
// under 13 pixels, and nothing wider than a small phone. The script serves the folder itself and gives a fixed answer in Claude's
// place: it needs no key, asks nobody and costs nothing.
// GG_CHROME=/path/to/chrome takes another browser than Playwright's own.
/* global window, document, getComputedStyle, NodeFilter -- the callbacks given to page.evaluate run in the page */
import AxeBuilder from '@axe-core/playwright';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { dirname, extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { chromium } from 'playwright';

const SITE = join(dirname(fileURLToPath(import.meta.url)), '..', 'dist');
if (!existsSync(join(SITE, 'index.html'))) throw new Error('no dist/: run `npm run build` first');
const { values: asked } = parseArgs({
  options: {
    size: { type: 'string' },
    theme: { type: 'string' },
    only: { type: 'string' },
    count: { type: 'boolean' },
  },
});
const SIZES = {
  phone: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true },
  wide: { viewport: { width: 1366, height: 850 } },
};
const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
};
/** what the Ask service would send, with everything that an answer can have around it */
const ANSWER = {
  answer:
    'Your 10th house, the one about work, is Taurus. Its ruler Venus sits in the 12th house, so tradition ties your work to what happens behind the scenes [c:abcdef12].',
  sources: [
    {
      id: 'abcdef12',
      title: 'The Brihat Jataka of Varaha Mihira',
      chapter: 'Livelihood',
      heading: '',
      verse: '10.1',
    },
  ],
  steps: ['The classical texts for “lord of the tenth house”'],
  outcome: 'answered',
  ai_generated: true,
  disclaimer: 'AI-generated. Answers are written by a language model and can be wrong.',
  receipt: {
    checked: 3,
    positions: 4,
    corrected: true,
    left_out: 1,
    by_engine: false,
    requests: 2,
    input_tokens: 5200,
    output_tokens: 180,
    cost_usd: 0.0013,
    seconds: 4.4,
  },
};
const server = createServer((request, response) => {
  if (request.url.startsWith('/api/')) {
    response.writeHead(200, { 'content-type': 'application/json' });
    return void response.end(JSON.stringify(ANSWER));
  }
  const path = normalize(join(SITE, decodeURIComponent(new URL(request.url, 'http://here').pathname)));
  const file = existsSync(path) && statSync(path).isDirectory() ? join(path, 'index.html') : path;
  const found = file.startsWith(SITE) && existsSync(file);
  response.writeHead(found ? 200 : 404, { 'content-type': TYPES[extname(file)] ?? 'text/html; charset=utf-8' });
  response.end(readFileSync(found ? file : join(SITE, 'missing.html')));
});
await new Promise((ready) => server.listen(0, '127.0.0.1', ready));
const HERE = `http://127.0.0.1:${server.address().port}`;

const press = (selector) => async (page) => {
  // the part of the page it is in may still be on its way: a fixed wait was too short once (29 December 2026)
  await page.locator(selector).first().waitFor({ state: 'attached' });
  await page.evaluate((s) => document.querySelector(s).click(), selector);
};
const tab = (name) => ({ at: '/', kept: { mode: 'transits' }, go: press(`[data-tab="${name}"]`) });
/** a section of the example chart. The address opens "Ask" when the page is ready, so a press before that was lost, and the check then looked
 *  at "Ask" under another name (found on 30 December 2026). A visitor can't press that early: the menu isn't there yet */
const ready = (page) => page.waitForFunction(() => performance.getEntriesByName('gg-ready').length > 0);
const part = (id) => ({
  at: '/?example=chart',
  go: async (page) => {
    await ready(page);
    await page.locator('#kOverview').waitFor();
    if (id === 'kOverview') return;
    // the simple view has four pages in the bar; the way to the others is the map
    const inMenu = `[data-ksec="${id}"]`;
    if (await page.locator(inMenu).count()) await press(inMenu)(page);
    else for (const at of ['#mapBtn', `[data-map-go="k:${id}"]`]) await press(at)(page);
    await page.locator('#kOverview').waitFor({ state: 'detached' });
    await page.locator(`#${id}`).first().waitFor();
  },
});
/** The Moon of the almanac has to be there, and as bright as its label says. It stayed empty when its picture didn't come, and while the time was
 *  running it began again from the dark at every hour (found by the owner, 31 December 2026) */
const theMoon = async (page) => {
  await press('[data-jump="moonPanel"]')(page);
  await page.waitForFunction(
    () => {
      const disc = document.querySelector('.moon-disc');
      const share = Number(/(\d+)% lit/.exec(disc?.getAttribute('aria-label') ?? '')?.[1]) / 100;
      if (!disc || !disc.width || Number.isNaN(share)) return false;
      const { data } = disc.getContext('2d').getImageData(0, 0, disc.width, disc.height);
      let [there, bright] = [0, 0];
      for (let i = 0; i < data.length; i += 4) {
        if (data[i + 3] > 128) there += 1;
        if (data[i + 3] > 128 && data[i] > 70) bright += 1;
      }
      // the disc fills its square but for the corners. A third of the lit part may be dark ground
      return there > 0.7 * (data.length / 4) && bright > 0.6 * share * there;
    },
    undefined,
    { timeout: 6000 },
  );
};
const SCREENS = {
  first: { at: '/' },
  moving: { at: '/', moves: true }, // for whoever has not asked for less motion: words that fade in must be readable, too
  // the journey through the sky: its beginning, the question with the answer that is held against the chart, and the doors (ADR 0164)
  sky: { at: '/?sky=1' },
  asked: { at: '/?sky=1', go: press('.lp-skip') },
  doors: { at: '/?sky=1', go: press('.lp-on') },
  today: { at: '/', kept: { mode: 'transits' } },
  almanac: tab('panchang'),
  moon: { ...tab('panchang'), go: async (page) => (await tab('panchang').go(page), theMoon(page)) },
  // without the picture that comes late, and while hour after hour goes by
  moonless: {
    ...tab('panchang'),
    without: '**/js/sky-textures.js',
    go: async (page) => (await tab('panchang').go(page), theMoon(page)),
  },
  moonruns: {
    ...tab('panchang'),
    moves: true,
    go: async (page) => {
      await tab('panchang').go(page);
      await theMoon(page);
      await page.evaluate(() => {
        const time = document.querySelector('#timeIn');
        window.runs = setInterval(() => {
          time.value = (Number(time.value) + 61) % 1440;
          time.dispatchEvent(new Event('input', { bubbles: true }));
        }, 250);
      });
      await page.waitForTimeout(1500);
      await theMoon(page);
      await page.evaluate(() => clearInterval(window.runs));
    },
  },
  month: {
    ...tab('month'),
    go: async (page) => {
      await tab('month').go(page);
      await page.locator('#mTitle').filter({ hasText: /\d/ }).waitFor(); // the days are worked out first; a heading that stays empty fails here
    },
  },
  events: {
    ...tab('events'),
    go: async (page) => {
      await tab('events').go(page);
      await page.locator('.ev-row').first().waitFor(); // the year is worked out first
    },
  },
  find: tab('find'),
  mine: tab('natal'),
  birth: { at: '/', kept: { mode: 'kundali' } },
  ask: { at: '/?example=1' },
  // the three pages of the bar, one after the other: the AI asks about the made-up person when no chart is there, and the birth chart comes back
  astro: {
    at: '/',
    go: async (page) => {
      await press('#modeSeg [data-mode="ask"]')(page);
      await page.locator('#kAsk').waitFor();
      await press('#modeSeg [data-mode="kundali"]')(page);
      await page.locator('#kOverview').waitFor();
      await press('#modeSeg [data-mode="ask"]')(page);
      await page.locator('body.mode-ask #kAsk').waitFor();
    },
  },
  // the simple view, chosen in Settings, and that nothing of it is lost
  simple: {
    at: '/?example=chart',
    go: async (page) => {
      await ready(page);
      await press('#settingsBtn')(page);
      await press('#settingsDlg [data-set="level"][data-val="1"]')(page);
      await press('#setClose')(page);
      await page.locator('body.lvl-1 #kOverview').waitFor();
    },
  },
  simplesky: { at: '/', kept: { mode: 'transits', level: 1 } },
  contents: {
    at: '/',
    go: async (page) => {
      await ready(page);
      await press('[data-page="k:kMatch"]')(page);
      await page.locator('#view-kundali').waitFor();
    },
  },
  now: { at: '/?open=now', go: ready },
  answer: {
    at: '/',
    go: async (page) => {
      await page.locator('.fv-ask').click();
      await page.locator('#kAskLog .an-foot').waitFor();
    },
  },
  details: {
    at: '/',
    go: async (page) => {
      await SCREENS.answer.go(page);
      await page.evaluate(() => document.querySelectorAll('#kAsk details').forEach((fold) => (fold.open = true)));
    },
  },
  time: { at: '/', kept: { mode: 'transits' }, go: press('.dock-tog') },
  ...Object.fromEntries(
    [
      'kOverview',
      'kChart',
      'kCompare',
      'kPlanets',
      'kDasha',
      'kLedger',
      'kData',
      'kGochara',
      'kYear',
      'kRemedies',
      'kMatch',
      'kFamily',
    ].map((id) => [id, part(id)]),
  ),
  // parts that only somebody at the level of a practitioner sees
  ...Object.fromEntries(
    [
      'kHouses',
      'kVargas',
      'kBala',
      'kYogas',
      'kDosha',
      'kAV',
      'kAvastha',
      'kJaimini',
      'kKP',
      'kPoints',
      'kVarsha',
      'kMuhurta',
      'kPrashna',
      'kAnnual',
      'kRead',
      'kNotes',
      'kRect',
    ].map((id) => [id, { ...part(id), kept: { level: 3 } }]),
  ),
  // "My day": the sky of today over a birth chart
  ...Object.fromEntries(
    [
      'nHero',
      'nPower',
      'nWeek',
      'nNotes',
      'nAhead',
      'nAlerts',
      'nGochara',
      'nHouses',
      'nLords',
      'nShani',
      'nSudarshana',
      'nSBC',
      'nKota',
      'natalCross',
      'nVarga',
    ].map((id) => [
      id,
      {
        at: '/?example=1',
        kept: { level: 3 },
        go: async (page) => {
          await ready(page);
          for (const at of ['[data-mode="transits"]', '[data-tab="natal"]', `[data-sec="${id}"]`])
            await press(at)(page);
          await page.locator(`#${id}`).first().waitFor();
        },
      },
    ]),
  ),
  points: {
    at: '/?example=1',
    kept: { level: 3 },
    go: async (page) => {
      await ready(page);
      for (const at of ['[data-mode="transits"]', '[data-tab="natal"]', '[data-sec="nAV"]']) {
        await press(at)(page);
        await page.waitForTimeout(300);
      }
      await page.locator('#nAV .kk-strip').waitFor();
    },
  },
  place: { at: '/', go: press('#locBtn') },
  // all pages as a sky (ADR 0197)
  map: {
    at: '/?example=1',
    go: async (page) => {
      await ready(page);
      await press('#mapBtn')(page);
      await page.locator('.starmap[open] .sm-star').first().waitFor();
      await page.waitForTimeout(900); // the stars fade in
    },
  },
  settings: { at: '/', go: press('#settingsBtn') },
  glossary: { at: '/', go: press('#glossBtn') },
  about: { at: '/about/' },
  terms: { at: '/terms/' },
  privacy: { at: '/privacy/' },
  credits: { at: '/credits/' },
  missing: { at: '/nowhere' },
};

if (asked.count) {
  console.log(Object.keys(SCREENS).length); // for evals/count_work.py
  process.exit(0);
}

/** what axe has no rule for */
const look = () => {
  const seen = (node) => node.checkVisibility({ opacityProperty: true, visibilityProperty: true });
  const open = document.querySelector('dialog[open]') ?? document.body;
  const headings = [...document.querySelectorAll('h1')].filter(seen).map((h) => h.textContent.trim());
  const small = new Map();
  // what a visitor must never read: "${tr('Daily reminders')}" stood on a button (30 December 2026)
  // Nor a name of an earlier version, or an inner one: a beginner's phone had a page called "kData" (31 December 2026)
  const code =
    open.innerText.match(
      /.{0,30}(?:\$\{|\$\(|\bNaN\b|\bundefined\b|\[object |\bk[A-Z][a-z]{3,}\b|Kundali half|Ask box|Ask Claude|My transits).{0,30}/g,
    ) ?? [];
  const words = document.createTreeWalker(open, NodeFilter.SHOW_TEXT);
  while (words.nextNode()) {
    const node = words.currentNode.parentElement;
    if (!words.currentNode.data.trim() || !seen(node) || node.closest('svg, canvas, [aria-hidden="true"], sup, sub'))
      continue;
    const size = parseFloat(getComputedStyle(node).fontSize);
    if (size < 12.95)
      small.set(`${node.tagName.toLowerCase()}.${node.className || node.parentElement.className} ${size}px`, 1);
  }
  // the three pages stand in the big bar, or in the small one once that is out of sight, and never in both
  const twice = ['modeSeg', 'modeMini'].every((id) => {
    const at = document.getElementById(id)?.getBoundingClientRect();
    return at && at.height > 0 && at.bottom > 0;
  });
  return {
    headings,
    code,
    twice,
    small: [...small.keys()],
    wide: document.documentElement.scrollWidth - window.innerWidth,
  };
};

let failed = 0;
const say = (where, what) => {
  failed += 1;
  console.log(`FAIL ${where}: ${what}`);
};
const browser = await chromium.launch({
  args: ['--no-proxy-server'],
  ...(process.env.GG_CHROME && { executablePath: process.env.GG_CHROME }),
});
const sizes = asked.size ? asked.size.split(',') : Object.keys(SIZES);
const themes = asked.theme ? asked.theme.split(',') : ['dark', 'light'];
const names = asked.only ? asked.only.split(',') : Object.keys(SCREENS);
const visit = async (context, theme, { at, kept = {}, go, moves, without }) => {
  const page = await context.newPage();
  if (without) await page.route(without, (route) => route.abort());
  if (moves) await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto(`${HERE}/robots.txt`);
  const state = { level: 3, theme, themeMigrated: true, theme46: true, theme48: true, ...kept };
  await page.evaluate((s) => {
    sessionStorage.setItem('graha-gati:v2', JSON.stringify(s));
    sessionStorage.setItem('graha-gati:sky-seen', '1'); // the journey opens the front door once in a tab; it has screens of its own below
  }, state);
  await page.goto(HERE + at, { waitUntil: 'load' });
  if (existsSync(join(SITE, at, 'index.html')) || at.startsWith('/?')) await page.waitForTimeout(600);
  await go?.(page);
  await page.waitForTimeout(moves ? 3000 : 500);
  return page;
};
await Promise.all(
  sizes.flatMap((size) =>
    themes.map(async (theme) => {
      const context = await browser.newContext({ ...SIZES[size], reducedMotion: 'reduce' });
      // as a person gets it, and not as the page once treated automated browsers (ADR 0153)
      await context.addInitScript(() => Object.defineProperty(navigator, 'webdriver', { get: () => false }));
      for (const name of names) {
        const where = `${name} (${size}, ${theme})`;
        try {
          const page = await visit(context, theme, SCREENS[name]);
          const { violations } = await new AxeBuilder({ page }).analyze();
          for (const v of violations)
            say(
              where,
              `${v.impact} ${v.id} at ${v.nodes.length}: ${v.nodes
                .slice(0, 3)
                .map((n) => n.target.join(' '))
                .join(' | ')}`,
            );
          const { headings, code, twice, small, wide } = await page.evaluate(look);
          if (twice) say(where, 'the three pages stand there twice');
          // a chart or Astro AI that a link opens begins at its top: on a phone the names of the three pages were gone already
          const down = await page.evaluate(() => Math.round(window.scrollY));
          if (down > 4 && !SCREENS[name].go && /^\/\?(example|open=k)/.test(SCREENS[name].at))
            say(where, `opens ${down} px below its top`);
          if (headings.length !== 1) say(where, `${headings.length} h1: ${headings.join(' | ')}`);
          if (code.length) say(where, `program code to read: ${code.slice(0, 3).join(' | ')}`);
          if (small.length) say(where, `text under 13 px: ${small.slice(0, 12).join(', ')}`);
          if (wide > 0) say(where, `${wide} px wider than the window`);
          if (size === 'phone') {
            await page.setViewportSize({ width: 320, height: 640 });
            await page.waitForTimeout(150);
            const more = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
            if (more > 0) say(where, `${more} px wider than a window of 320`);
          }
          await page.close();
        } catch (error) {
          say(where, String(error).split('\n')[0]);
        }
      }
      await context.close();
    }),
  ),
);
await browser.close();
server.close();
console.log(
  failed ? `${failed} to repair` : `ok: ${names.length} screens, ${sizes.join(' and ')}, ${themes.join(' and ')}`,
);
process.exitCode = failed ? 1 : 0;
