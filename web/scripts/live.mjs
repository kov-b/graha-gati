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
// the page as a person gets it: a film once stood over the first view, and hid from automated browsers (ADR 0153)
await ctx.addInitScript(() => Object.defineProperty(navigator, 'webdriver', { get: () => false }));
const page = await ctx.newPage();
const urls = [];
const sent = [];
const broken = [];
page.on('request', (r) => {
  urls.push(r.url());
  if (r.method() === 'POST') sent.push(r.postData() ?? '');
});
page.on('pageerror', (e) => broken.push(String(e)));
page.on('response', (r) => r.status() >= 400 && broken.push(`${r.status()} ${r.url()}`));

const front = await page.goto(`${SITE}/`);
await page.locator('.top-actions .demo-link').waitFor({ timeout: 30000 });
check((await page.title()).includes('Graha Gati'), 'the first page is there');
check(front.headers()['x-robots-tag'] === 'noindex', 'it is not for search engines');
const first = page.locator('.fv-ask');
const seen = await first.evaluate((button) => {
  const at = button.getBoundingClientRect();
  return button.contains(document.elementFromPoint(at.x + at.width / 2, at.y + at.height / 2));
});
check(seen, 'nothing stands over the first question');
await page.getByRole('link', { name: 'Ask Claude', exact: true }).click();
await page.locator('#kAskIn').waitFor({ timeout: 30000 });
check(
  await page.locator('#kAsk').getByText('You are asking an AI, not a person.').isVisible(),
  '"Ask Claude" opens the example chart at Ask, which says it is an AI',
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
check(log.includes('Looked up:'), 'the page shows what was looked up');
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
const command = (await page.locator('#mcp').textContent()) ?? '';
check(command.endsWith(`${new URL(SITE).origin}/mcp`), '"How it uses Claude" gives the MCP command for this address');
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
