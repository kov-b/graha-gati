// The page's words, terms, privacy and credits. These are promises: each test holds one to what the site really does or to
// what a licence asks for.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import PLAIN from '../src/ui/words/plain.json';

const read = (path: string) => readFileSync(path, 'utf8');
const demo = (name: string) => read(`page/${name}`).replace(/\s+/g, ' ');
const PAGES = ['about', 'terms', 'privacy', 'credits'];
const ui = () =>
  readdirSync('src/ui/split')
    .map((name) => read(join('src/ui/split', name)))
    .join('\n');

describe('the page', () => {
  it('links its terms, privacy and credits from every page, and beside the Ask button', () => {
    for (const page of PAGES)
      for (const other of ['terms', 'privacy', 'credits'])
        if (page !== other) expect(demo(`${page}.html`), `${page} → ${other}`).toContain(`href="/${other}/"`);
    const script = demo('demo.js');
    for (const page of PAGES) expect(script).toContain(`link('/${page}/'`);
    expect(script).toContain('By asking, you confirm that you are 18 or over and accept the ');
    // the answer check reads English only, and the model is told to write it: a Hindi question gets an English answer
    expect(script).toContain('It answers in English, the language the engine can check.');
  });

  it('says who runs it and how to reach them, from one file', () => {
    // where a visitor looks for it: what the data is used for, their rights, and questions about the terms
    expect(demo('privacy.html').match(/\{\{contact\}\}/g)).toHaveLength(2);
    expect(demo('terms.html')).toContain('{{contact}}');
    for (const page of ['terms', 'privacy']) expect(demo(`${page}.html`)).toContain('{{run}}');
    const owner = JSON.parse(demo('owner.json'));
    expect(Boolean(owner.name)).toBe(Boolean(owner.email)); // both, or neither yet
    if (owner.email) expect(owner.email).toMatch(/^[^@\s]+@[^@\s]+\.[a-z]{2,}$/i);
  });

  it('gives nobody a caste: the Varna row shows its point only', () => {
    const matching = read('src/ui/split/matching.js');
    expect(matching).not.toMatch(/Shudra|Vaishya|Kshatriya|Brahmin/);
    expect(matching).toContain("row('Varna', 1, vg >= vb ? 1 : 0, '–', '–',");
  });

  it('says how long it keeps what a visitor adds: until the tab closes', () => {
    expect(ui()).toContain('kept with the chart until you close this tab');
    expect(ui()).not.toMatch(/saved only in this browser|kept in this browser/);
    expect(demo('demo.js')).toContain("Object.defineProperty(window, 'localStorage'"); // and what makes it so
  });

  it('names its tab, the example and the way back from a mistyped address', () => {
    expect(demo('index.html')).toContain('<title>Graha Gati: Vedic charts, explained by Claude</title>');
    expect(demo('demo.js')).toContain("birth.label = 'A made-up person'"); // "A made-up person's birth chart"
    expect(demo('demo.js')).toContain("ask.setAttribute('aria-label', 'Ask Claude')"); // a small phone shows "Ask"
    expect(demo('missing.html')).toContain('href="/"');
  });

  it('has a picture for a link that somebody shares, of the size it says, and lets nobody else look for it', () => {
    const page = demo('index.html');
    expect(page).toContain('property="og:image" content="https://graha-gati.onrender.com/page/share.png"');
    const png = readFileSync('page/share.png');
    const [wide, high] = [png.readUInt32BE(16), png.readUInt32BE(20)];
    expect(page).toContain(`property="og:image:width" content="${wide}"`);
    expect(page).toContain(`property="og:image:height" content="${high}"`);
    const robots = read('dist/robots.txt');
    expect(robots).toMatch(/User-agent: LinkedInBot\n[\s\S]*Allow: \/\n\nUser-agent: \*\nDisallow: \/\n$/);
  });

  it('says that a question about danger stays in the tab', () => {
    expect(demo('privacy.html')).toContain(
      'Your browser keeps it for this tab and sends it along with each later question',
    );
    expect(demo('ask.js')).toContain('sessionStorage.setItem(HELD, question)');
  });

  it('lets a keyboard scroll every code box', () => {
    for (const page of PAGES) expect(demo(`${page}.html`), page).not.toMatch(/<pre(?![^>]*tabindex)(?![^>]*wrap)/);
  });

  it('says plain words first, and a Sanskrit term only in brackets', () => {
    const terms =
      /kundali|gochara|tithi|nakshatra|panchanga|panchangam|dasha|vratas?|yogas?|choghadiya|karana|sankranti|muhurtam?|rasi|navamsa|lagna|vakri|margi|transits/gi;
    for (const words of Object.values(PLAIN)) expect(words.replace(/\([^()]*\)/g, ''), words).not.toMatch(terms);
  });

  it('never lays the time bar over the page, and shows no text under 13 pixels', () => {
    expect(demo('demo.css')).toMatch(/#dock \{ position: static;/);
    for (const sheet of ['demo.css', 'first.css', 'year.css'])
      for (const [rule, size] of demo(sheet).matchAll(/font(?:-size)?: [^;]*?([\d.]+)px/g))
        if (size !== '0') expect(Number(size), `${sheet}: ${rule}`).toBeGreaterThanOrEqual(13);
  });

  it('begins the page about itself with a part for everybody, and keeps the long one for engineers under it', () => {
    const [people, engineers] = demo('about.html').split('<h2 id="engineers">');
    const words = people!
      .slice(people!.indexOf('<h1>'))
      .replace(/<[^>]+>/g, ' ')
      .trim()
      .split(/\s+/);
    expect(words.length).toBeLessThan(180);
    for (const said of [
      'personal project, built with AI coding agents',
      'stores nothing',
      'not all',
      'tradition, not science',
    ])
      expect(people).toContain(said);
    expect(people).not.toContain('{{'); // the numbers stand where they are explained
    expect(engineers).toContain('{{claude}}');
  });

  it('gives the check its fair number, and says that the first one was not', () => {
    const about = demo('about.html');
    expect(about).toContain('sentences the check could not read had been left out of the count');
    for (const key of ['real.first', 'kind.now', 'kind.house', 'kind.star']) expect(about).toContain(`{{pct:${key}}}`);
    // and how it did on texts it had never seen, its false alarms included
    expect(about.replace(/\s+/g, ' ')).toContain('only {{alarms.real}} of {{alarms}} alarms on new texts were real');
  });

  it('publishes what came out of an exam: a later look may lower a number and never raise it', () => {
    // the rules of the third exam were corrected after its answers had been seen, and by those it would be 67
    expect(read('numbers.mjs')).toContain('{ passed: Math.min(r.passed, r.passed_then), passed_then: r.passed_then }');
    const exams = '../evals/data/ask_agent';
    const name = '20261225T001529Z-claude-haiku-5-5-fresh.json';
    expect(JSON.parse(read(`${exams}/results/${name}`)).passed).toBe(64);
    expect(JSON.parse(read(`${exams}/read/${name}`)).passed_the_rules).toBe(64);
  });

  it('calls its own list of terms by its name, and no classical text', () => {
    const ask = read('page/ask.js');
    const part = (name: string) => new RegExp(`function ${name}\\(\\w+\\) \\{[\\s\\S]*?\\n {2}\\}`).exec(ask)![0];
    const marks = ask.match(/ {2}var (?:LOOKED|SOURCES|MADE|GO_ON) = .+;/g)!.join('\n');
    const make = new Function(`${marks}\n${part('withSources')}\n${part('bare')}\nreturn { withSources, bare };`);
    const { withSources, bare } = make() as Record<'withSources' | 'bare', (x: unknown) => string>;
    const own = {
      id: 'aaaaaa',
      title: 'Graha Gati glossary',
      chapter: 'Glossary',
      heading: 'Sade Sati',
      verse: 'sade-sati',
    };
    const old = {
      id: 'bbbbbb',
      title: 'The Brihat Samhita of Varaha Mihira',
      chapter: 'Saturn',
      heading: '',
      verse: '104.41',
    };
    const with_ = (sources: object[]) => withSources({ answer: 'So it is. [c:aaaaaa] [c:bbbbbb]', sources, steps: [] });
    expect(with_([own])).toContain('**Sources: this app’s own glossary**\n[1] This app’s own glossary, Sade Sati');
    expect(with_([old])).toContain(
      '**Sources: the classical texts**\n[1] The Brihat Samhita of Varaha Mihira, Saturn, 104.41',
    );
    expect(with_([old, own])).toContain('**Sources: the classical texts and this app’s own glossary**');
    expect(bare(with_([old, own]))).toBe('So it is. [2] [1]'); // Claude is not sent the list back as its own words
  });

  it('says that a sentence was left out, and then not that everything was put right', () => {
    const ask = read('page/ask.js');
    const source = /function made\(r\) \{[\s\S]*?\n {2}\}/.exec(ask)![0];
    const made = new Function(`var MADE = ''; ${source}; return made;`)() as (r: object) => string;
    const r = {
      checked: 6,
      positions: 8,
      corrected: true,
      left_out: 0,
      requests: 2,
      input_tokens: 3000,
      output_tokens: 100,
      seconds: 4,
    };
    expect(made(r)).toBe(
      '6 of 8 positions checked by the engine, after Claude put its first version right · 2 requests to Claude · 3,100 tokens · 4 s*',
    );
    expect(made({ ...r, left_out: 1 })).toContain(
      '6 of 8 positions checked by the engine · one sentence it did not confirm left out · 2',
    );
    expect(made({ ...r, checked: 0, positions: 1 })).toContain('0 of 1 position checked by the engine');
    expect(made({ ...r, left_out: 2 })).not.toContain('put its first version right');
    expect(made({ ...r, left_out: 1, by_engine: true })).toContain(
      'left out · the reply is the engine’s own · 2 requests',
    );
  });

  it('opens the example at Ask with nothing over it: the first-visit tour counts as seen', () => {
    expect(demo('demo.js')).toContain('guide: { transits: true, kundali: true }');
    const shell = read('src/ui/split/shell.js');
    expect(shell).not.toMatch(/setInterval\([^\n]*guide/); // the tour comes when somebody asks for it, and never by itself (ADR 0165)
    expect(read('page/index.html')).toContain('data-guide-start');
  });

  it('has a page behind every link to itself', () => {
    for (const page of PAGES) {
      expect(existsSync(`dist/${page}/index.html`), `${page}: run npm run build first`).toBe(true);
      for (const [, path] of demo(`${page}.html`).matchAll(/href="\/([a-z]+)\/"/g)) expect(PAGES).toContain(path);
    }
  });

  it('says that Ask is an AI that can be wrong, and that a reading is not advice', () => {
    const terms = demo('terms.html');
    expect(terms).toContain('not by a person. They can be wrong. Check facts yourself');
    expect(terms).toContain('Nothing here is medical, psychological, legal or financial advice');
    expect(terms).toContain('None is a cure for anything');
    for (const number of ['988', '14416', '112']) expect(terms).toContain(number);
  });

  it('names who made what it shows, with the licence and what was changed', () => {
    const credits = demo('credits.html');
    for (const [owner, licence] of [
      ['https://www.solarsystemscope.com/textures/', 'https://creativecommons.org/licenses/by/4.0/'],
      ['https://www.geonames.org/', 'https://creativecommons.org/licenses/by/4.0/'],
      ['All India Pincode Directory', 'https://www.data.gov.in/Godl'],
      ['https://github.com/ofrohn/d3-celestial', '{{d3celestial}}'],
    ]) {
      expect(credits).toContain(owner);
      expect(credits).toContain(licence);
    }
    expect(credits.match(/Changed here:/g)).toHaveLength(4);
    const bsd = demo('d3-celestial-LICENSE.txt');
    expect(bsd).toContain('Copyright (c) 2015, Olaf Frohn');
    expect(bsd).toContain('THIS SOFTWARE IS PROVIDED BY THE COPYRIGHT HOLDERS');
    expect(existsSync('public/fonts/OFL.txt')).toBe(true);
  });
});

it('shows a person nothing that it hides from an automated browser', () => {
  // twice something stood over the headline of every first visit, and every check of ours was green, because it hid from them (ADR 0153, 0165)
  const all = [
    ...readdirSync('src', { recursive: true }),
    ...readdirSync('page').map((name) => join('..', 'page', name)),
  ]
    .map(String)
    .filter((name) => /\.(?:js|ts|html)$/.test(name));
  expect(all.length).toBeGreaterThan(50);
  expect(all.filter((name) => read(join('src', name)).includes('navigator.webdriver'))).toEqual([]);
});

it('names the two halves the same way in the menu, in the search window and beside a place', () => {
  const page = read('page/index.html');
  const shell = read('src/ui/split/shell.js');
  for (const [name, plain] of [
    ['Transits', 'The sky'],
    ['Kundali', 'Birth chart'],
  ] as const) {
    expect(PLAIN[name]).toBe(plain);
    expect(page).toContain(`<b data-tr="${name}">`);
    expect(shell).toContain(`add('Go to', tr('${name}')`);
  }
  expect(shell).not.toMatch(/add\('Go to', '(?:Transits|Kundali)'/);
  expect(page).not.toContain('muhurtas, horas and lagna'); // three words nobody who comes from the front page has met
});
