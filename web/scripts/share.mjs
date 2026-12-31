#!/usr/bin/env node
// The picture for a link that somebody shares (page/share.png, 1200 by 630), drawn from the first view of the running service:
//   node scripts/share.mjs http://localhost:8080
// It shows the wheel of today's sky, which is nobody's birth, and no date. The photos of the sky stay out, since their licence asks for a name beside them.
/* global document -- the callback given to page.evaluate runs in the page */
import { chromium } from 'playwright';

const SITE = process.argv[2]?.replace(/\/$/, '');
if (!SITE) throw new Error('usage: node scripts/share.mjs <url>');
const browser = await chromium.launch({
  args: ['--no-proxy-server'],
  ...(process.env.GG_CHROME && { executablePath: process.env.GG_CHROME }),
});
const page = await browser.newPage({ viewport: { width: 1200, height: 630 }, reducedMotion: 'reduce' });
await page.goto(`${SITE}/?open=sky`);
await page.locator('.fv-ask').waitFor();
await page.locator('.wheel').first().waitFor();
await page.waitForTimeout(3000); // until the wheel is drawn
await page.evaluate(() => {
  const wheel = document.querySelector('.wheel').cloneNode(true);
  const words = document.querySelector('.fv').cloneNode(true);
  words.querySelectorAll('.fv-own, .fv-note, .fv-now, .fv-doors').forEach((part) => part.remove());
  words.querySelector('.fv-lead').textContent =
    'Vedic positions to the second of arc, divisional charts, strengths, periods and the almanac. Free to copy and to download.';
  const name = document.createElement('p');
  name.className = 'share-name';
  name.textContent = '✦ GRAHA GATI';
  words.prepend(name);
  const card = document.createElement('div');
  card.className = 'land share';
  card.append(words, wheel);
  document.body.append(card); // over the page, which holds the drawings of the planets' signs
  const style = document.createElement('style');
  style.textContent = `
    body { background: none !important; }
    .share { position: fixed !important; inset: 0; z-index: 2147483647; background: radial-gradient(circle at 74% 50%, #1c2358 0, #0c1130 46%, #060913 100%); }
    .share .fv { position: absolute !important; left: 64px !important; top: 92px !important; width: 560px !important; opacity: 1 !important; transform: none !important; }
    .share h1 { font-size: 78px !important; line-height: 1.02 !important; }
    .share .fv-lead { font-size: 25px !important; line-height: 1.45 !important; max-width: 500px !important; }
    .share .fv-q { font-size: 19px !important; }
    .share-name { font: 500 19px/1 var(--f-ui); letter-spacing: .3em; color: #f3d08a; margin: 0 0 26px; }
    .share .wheel { position: absolute !important; right: 22px !important; left: auto !important; top: 50px !important; width: 530px !important; height: 530px !important; opacity: 1 !important; transform: none !important; }`;
  document.head.append(style);
});
await page.waitForTimeout(300);
await page.screenshot({ path: 'page/share.png' });
await browser.close();
