#!/usr/bin/env node
// The running service in a real browser, here or once it is live:
//   node scripts/live.mjs https://<its address>
// It asks one real question, so with a key it costs one answer (well under a cent).
/* global window, document -- the callbacks given to page.evaluate run in the page */
import { chromium } from 'playwright';

const SITE = process.argv[2]?.replace(/\/$/, '');
if (!SITE) throw new Error('usage: node scripts/live.mjs <url>');
let failed = 0;
const check = (ok, what) => {
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`);
  if (!ok) failed += 1;
};
// GG_CHROME=/path/to/chrome takes another browser than Playwright's own
const browser = await chromium.launch({
  args: ['--no-proxy-server'],
  ...(process.env.GG_CHROME && { executablePath: process.env.GG_CHROME }),
});
const ctx = await browser.newContext({ viewport: { width: 1280, height: 860 } });
// the page as a person gets it: the journey through the sky first, which once hid from automated browsers (ADR 0153, 0164)
await ctx.addInitScript(() => Object.defineProperty(navigator, 'webdriver', { get: () => false }));
const page = await ctx.newPage();
const urls = [];
const sent = [];
const broken = [];
const replies = [];
page.on('request', (r) => {
  urls.push(r.url());
  if (r.method() === 'POST') sent.push(r.postData() ?? '');
});
page.on('requestfinished', (r) => r.method() === 'POST' && replies.push(r.response().then((a) => a.text())));
page.on('pageerror', (e) => broken.push(String(e)));
page.on('response', (r) => r.status() >= 400 && broken.push(`${r.status()} ${r.url()}`));

const front = await page.goto(`${SITE}/`);
await page.locator('#modeSeg [data-mode="ask"]').waitFor({ state: 'attached', timeout: 30000 });
check((await page.title()).includes('Graha Gati'), 'the first page is there');
check(front.headers()['x-robots-tag'] === 'noindex', 'it is not for search engines');
check(
  !/built by|coding agents|not a science|how to check/i.test(await page.content()),
  'it speaks to people who read charts, and not of its code',
);
await page.locator('#launch [data-lp="transits"]').first().click({ timeout: 30000 });
await page.locator('#launch').waitFor({ state: 'hidden', timeout: 30000 });
const table = await page.locator('#fvNow tbody tr').allTextContents();
check(
  table.length === 9 && table.every((row) => /\d+°\d\d′\d\d″/.test(row)),
  'the nine planets stand in the first table, to the second of arc',
);
const first = page.locator('#firstView .fv-ask');
// the link runs over two lines, and the middle of the box around both is the gap between them
const seen = await first.evaluate((link) => {
  const [line] = [...link.getClientRects()].sort((a, b) => b.width - a.width);
  return link.contains(document.elementFromPoint(line.x + line.width / 2, line.y + line.height / 2));
});
check(seen, 'nothing stands over the way to the AI');
await first.click();
await page.locator('#kAskIn').waitFor({ timeout: 30000 });
check(
  await page.locator('#kAsk').getByText('You are asking an AI, not a person.').isVisible(),
  'it opens Astro AI with the example chart, which says it is an AI',
);
await page.locator('[data-ask-seed]').last().click();
const answered = await page
  .waitForFunction(() => /AI-generated\. Answers/.test(document.querySelector('#kAskLog')?.textContent ?? ''), null, {
    timeout: 90000,
  })
  .then(
    () => true,
    () => false,
  );
const log = (await page.locator('#kAskLog').textContent()) ?? '';
check(answered, 'Claude answers');
// Claude looks something up only when the question needs it, so the service's own reply says what the page has to show
const steps = (await Promise.all(replies)).join('').match(/^event: step$/gm)?.length ?? 0;
check(log.includes('Looked up:') === steps > 0, `the page shows what was looked up for this answer (${steps})`);
const asked = sent.length === 1 ? JSON.parse(sent[0]) : { chart: '' };
check(
  asked.chart.startsWith('CHART: name, birth date, time and place withheld') &&
    !/1990|Hyderabad|06:30|17\.38|78\.48|made-up/.test(sent.join('')),
  'only the summary is sent, with no birth detail',
);
await page.locator('.k-sent summary').click();
check((await page.locator('.k-sent pre').textContent()) === asked.chart, 'what is sent is exactly what the page shows');
await page.goto(`${SITE}/about/`); // this page does not replace the browser's own storage: what the device really holds
const kept = await page.evaluate(() => ({ device: window.localStorage.length, cookies: document.cookie }));
check(kept.device === 0 && kept.cookies === '', 'nothing is kept on the device');
await page.goto(`${SITE}/?example=chart`);
await page.locator('[data-ksec="kData"]').first().waitFor({ state: 'attached', timeout: 30000 });
await page.evaluate(() => document.querySelector('[data-ksec="kData"]').click());
await page.locator('#kData .rd-sec').last().waitFor({ timeout: 30000 });
check((await page.locator('#kData .rd-sec').count()) > 15, 'a chart has its raw data in tables');
await page.evaluate(() => document.querySelector('#modeSeg [data-mode="transits"]').click());
const level = page.locator('#levelNote select');
await level.selectOption({ label: 'Beginner' });
const simple = await page.evaluate(() => document.body.classList.contains('lvl-1'));
await level.selectOption({ label: 'Advanced' });
check(
  simple && !(await page.locator('#settingsDlg').isVisible()),
  'the level is chosen where it stands, without a way through Settings',
);
await page.evaluate(() => window.scrollTo({ top: 1500, behavior: 'instant' }));
await page.evaluate(() => document.querySelector('[data-tab="panchang"]').click());
check((await page.evaluate(() => window.scrollY)) === 0, 'a page begins at its top');
await page.locator('.moon-disc').waitFor({ timeout: 30000 });
await page.waitForTimeout(3000);
const lit = await page.evaluate(() => {
  const disc = document.querySelector('.moon-disc');
  const { data } = disc.getContext('2d').getImageData(0, 0, disc.width, disc.height);
  let there = 0;
  for (let i = 3; i < data.length; i += 4) there += data[i] > 128 ? 1 : 0;
  return there / (data.length / 4);
});
check(lit > 0.7, 'the Moon of the almanac is drawn');
await page.goto(`${SITE}/privacy/`);
check(await page.getByRole('heading', { name: 'What goes where' }).isVisible(), 'privacy and terms are there');
check(broken.length === 0, `nothing failed on any page${broken.length ? `: ${broken.slice(0, 3).join('; ')}` : ''}`);
check(
  urls.every((u) => u.startsWith('data:') || u.startsWith('blob:') || new URL(u).origin === new URL(SITE).origin),
  'nothing is asked of another site',
);
const rpc = (method, params) =>
  fetch(`${SITE}/mcp`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', accept: 'application/json, text/event-stream' },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
  }).then((r) => r.json());
const hello = await rpc('initialize', {
  protocolVersion: '2026-07-28',
  capabilities: {},
  clientInfo: { name: 'live-check', version: '1' },
});
check(hello.result?.serverInfo?.name === 'graha-gati-free', 'the MCP tools answer at /mcp, with no key');
await browser.close();
if (failed) process.exit(1);
