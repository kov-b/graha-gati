// The page's words, terms, privacy and credits. These are promises: each test holds one to what the site really does or to
// what a licence asks for.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { languageRow, OPT_GROUPS, SHOWN_LANGUAGES } from '../src/ui/core-tables';
import PLAIN from '../src/ui/words/plain.json';
import { numbers } from '../numbers.mjs';

const read = (path: string) => readFileSync(path, 'utf8');
const demo = (name: string) => read(`page/${name}`).replace(/\s+/g, ' ');
const PAGES = ['about', 'terms', 'privacy', 'credits'];
const doc = (name: string) => read(`../${name}`).replace(/\s+/g, ' ');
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
    // a name may stand alone, and the issues on GitHub are the way to them then; an address without a name is nobody's
    if (owner.email) expect(owner.name).toBeTruthy();
    if (owner.email) expect(owner.email).toMatch(/^[^@\s]+@[^@\s]+\.[a-z]{2,}$/i);
  });

  it('is in English only for now, and keeps its other languages in the code (ADR 0175)', () => {
    expect(SHOWN_LANGUAGES).toEqual(['en']);
    const rows = Object.values(OPT_GROUPS).flat();
    expect(rows.map((row) => row.key)).not.toContain('lang');
    expect(JSON.stringify(rows)).not.toMatch(/English \(Telugu|[\u0900-\u0dff]/);
    expect(languageRow.opts.map(([value]) => value)).toEqual(['en', 'hi', 'te', 'ta', 'kn', 'ml', 'mr', 'gu', 'bn']);
    // a choice that somebody made before counts no more
    expect(ui()).toContain("if (!SHOWN_LANGUAGES.includes(S.lang)) S.lang = 'en';");
  });

  it('gives Claude the same glossary as the page: Rahu and Ketu in the 10th were corrected in one of the two only', () => {
    const page = new Map(
      (JSON.parse(read('src/ui/words/gloss.json')) as { GLOSS: string[][] }).GLOSS.map((e) => [e[0], e[3]]),
    );
    const library = JSON.parse(read('../library/glossary.json')) as { entries: { key: string; text: string }[] };
    expect(library.entries.length).toBeGreaterThan(40);
    for (const { key, text } of library.entries) if (page.has(key)) expect(text, key).toBe(page.get(key));
    // nor what an earlier version of the page did: Claude can quote it
    for (const { key, text } of library.entries)
      expect(text, key).not.toMatch(/single-file|scrub forward|header value/);
  });

  it('says behind the "?" beside Ask what is really sent, as the privacy page does (ADR 0181)', () => {
    const entries = (JSON.parse(read('src/ui/words/gloss.json')) as { GLOSS: string[][] }).GLOSS;
    const shown = entries.find(([key]) => key === 'ask')![3]!;
    const library = JSON.parse(read('../library/glossary.json')) as { entries: { key: string; text: string }[] };
    const searched = library.entries.find((entry) => entry.key === 'ask')!.text;
    expect(searched).toBe(shown); // the search reads it, and Claude could quote it
    // what the page did as an artifact on claude.ai: the whole chart, on the reader's own account
    expect(shown).not.toMatch(
      /claude\.ai|own account|whole computed chart|strengths|ashtakavarga|yogas|doshas|avasthas/,
    );
    // each kind of line that the service lets through, by its beginning, and how the entry says it. A line that is new there has no words here yet
    const said: Record<string, string[]> = {
      'CHART: ': ['ayanamsa', 'house system', 'nodes'],
      'BIRTH TIME UNKNOWN: ': ['a note when the birth time is unknown'],
      'ASCENDANT: ': ['the ascendant with its star, also in the navamsa'],
      'PLANETS:': ['sign, house, star, lord of that star and dignity', 'retrograde, combust or vargottama'],
      'HOUSE LORDS: ': ['house lords'],
      'OCCUPANTS: ': ['house'],
      'ASPECTS (rasi drishti):': ['aspects'],
      'KARAKAS (': ['chara karakas'],
      'VIMSHOTTARI: ': ['periods that run now'],
      'UPCOMING SUB-PERIODS: ': ['come next', 'without their dates'],
      'TRANSITS TODAY (': ["today's date", 'where the planets are today'],
    };
    const lines = read('../api/src/astroforge_api/ai/positions.py').split('LINES: Final[')[1]!.split('# fmt: skip')[0]!;
    const begins = [...lines.matchAll(/^ {4}\("([^"]+)",/gm)].map((m) => m[1]!);
    expect(begins).toEqual(Object.keys(said));
    for (const words of ['question', 'No name, birth date, birth time, place or degree', 'could be worked out'].concat(
      ...Object.values(said),
    ))
      expect(shown, words).toContain(words);
    const kundali = read('src/ui/split/kundali.js');
    expect(kundali).not.toMatch(/opened on claude\.ai|needs the claude\.ai viewer/);
  });

  it("calls the aspects of the planets by their name: rasi drishti is Jaimini's, of the signs", () => {
    const entries = (JSON.parse(read('src/ui/words/gloss.json')) as { GLOSS: string[][] }).GLOSS;
    const library = JSON.parse(read('../library/glossary.json')) as { entries: { key: string; text: string }[] };
    const texts = [...entries.map((e) => e[3]!), ...library.entries.map((e) => e.text)];
    for (const text of texts) expect(text).not.toMatch(/ras[h]?i drishti(?! is something else)/i);
    const [drishti] = entries.filter(([key]) => key === 'drishti');
    expect(drishti![3]).toContain('Graha drishti');
    // Rahu and Ketu are drawn with aspects unless somebody switches them off
    expect(drishti![3]).not.toContain('not shown');
    expect(read('src/ui/split/core.js')).toContain("S.nodeAsp = '579'");
    // the houses panel, and the same words as a key for the translations. The line that goes to Claude keeps its name: the service knows it so
    const kundali = read('src/ui/split/kundali.js');
    expect(kundali.match(/rasi drishti/g)).toHaveLength(1);
    expect(kundali).toContain("L.push('ASPECTS (rasi drishti): '");
    const panel = /tr\("(The twelve houses with their lords[^"]+)"\)/.exec(kundali)![1]!;
    const translated = JSON.parse(read('src/ui/words/desc-l10n.json')) as Record<string, Record<string, string>>;
    for (const language of ['te', 'hi']) expect(translated[language]![panel], language).toBeTruthy();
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
    expect(demo('index.html')).toContain('<title>Graha Gati: Vedic charts, almanac and raw data</title>');
    expect(demo('demo.js')).toContain("birth.label = 'A made-up person'"); // "A made-up person's birth chart"
    // the AI is the third page of the bar, and says beside its box that it is one (ADR 0198)
    expect(demo('index.html').match(/data-mode="ask"/g)).toHaveLength(2);
    expect(read('src/ui/split/kundali.js')).toContain('You are asking an AI, not a person.');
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
    // whoever asks Claude about a link: it obeys this file, and could not open the site. What collects text stays out
    const open = robots.split('Allow: /')[0]!;
    for (const reader of ['Claude-User', 'ChatGPT-User', 'Perplexity-User'])
      expect(open).toContain(`User-agent: ${reader}\n`);
    expect(open).not.toMatch(/ClaudeBot|GPTBot|Googlebot|SearchBot|Google-Extended|CCBot/);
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

  it('says on the page about itself what is here, what it rests on, and what an AI can get wrong', () => {
    const about = demo('about.html');
    for (const said of [
      'NASA/JPL’s DE440',
      'written by Claude, an AI made by Anthropic',
      'finds many mistakes, not all',
      'This site stores nothing',
      'somebody could work out the day of birth',
    ])
      expect(about, said).toContain(said);
    // the settings it speaks of are there
    const rows = Object.values(OPT_GROUPS).flat();
    const choices = (key: string) => rows.find((row) => row.key === key)!.opts.length;
    expect(about).toContain('six more ayanamsas');
    expect(choices('ayan')).toBe(7);
    expect(about).toContain('three kinds of cusps');
    expect(choices('houseSys')).toBe(3);
  });

  it('says on that page how often the version that answers here was right, in all of its exams, and where to look it up', () => {
    const about = read('dist/about/index.html').replace(/\s+/g, ' ');
    const n = numbers() as Record<string, number>;
    expect(about).toContain(
      `got ${n['today.answers']} questions that were new to it. The reply was right in ${n['today.right']}, and in ${n['today.false']} answers something was wrong`,
    );
    // the same as on the front page of the code, which has its own test: until 31 December this page spoke of the version before
    expect(doc('README.md')).toContain(`**${n['today.right']} of ${n['today.answers']}**`);
    expect(doc('README.md')).toContain(`In ${n['today.false']} answers something was false`);
    expect(about).toContain('Claude read them, not a person');
    expect(about).toContain('<a href="https://github.com/kov-b/graha-gati">');
  });

  it('gives the check its fair number, and says that the first one was not', () => {
    const lessons = doc('docs/lessons.md');
    const n = numbers() as Record<string, number>;
    const pct = (key: string) => `${(n[key]! * 100).toFixed(1)}%`;
    expect(lessons).toContain('sentences the check could not read had been left out of the count');
    expect(lessons).toContain(`the first version found ${pct('real.first')} of wrong signs and houses`);
    expect(lessons).toContain(`Today's finds ${pct('kind.now')} of all kinds`);
    // and how it did on texts it had never seen, its false alarms included
    expect(lessons).toContain(`only ${n['alarms.real']} of ${n.alarms} alarms on new texts were real`);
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
    const marks = ask.match(/ {2}var (?:LOOKED|SOURCES|FACTS|MADE|GO_ON) = .+;/g)!.join('\n');
    const make = new Function(
      `${marks}\n${part('withSources')}\n${part('facts')}\n${part('bare')}\nreturn { withSources, facts, bare };`,
    );
    const { withSources, facts, bare } = make() as Record<'withSources' | 'facts' | 'bare', (x: unknown) => string>;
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
    // nor the engine's lines under it (ADR 0212)
    const lines = facts({ facts: [{ id: 'H10', says: '10th house: Taurus.' }] });
    expect(lines).toBe('\n\n**The facts it rests on**\n10th house: Taurus.');
    expect(bare(`So it is.${lines}`)).toBe('So it is.');
    expect(facts({})).toBe(''); // the reply of the chart itself, or of a service from before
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
    // no code can promise "never": the net of rules noticed 6 of 20 harmful sentences that it hadn't seen (ADR 0185)
    expect(terms).not.toContain('never predicts');
    expect(terms.replace(/\s+/g, ' ')).toContain('the code withholds such an answer when it notices one');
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

// ---------- after the audit of 29 December 2026 (ADR 0167) ----------
const built = (page: string) =>
  read(page ? `dist/${page}/index.html` : 'dist/index.html')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ');
const CODE = 'https://github.com/kov-b/graha-gati';
const saved = (path: string) => JSON.parse(read(`../evals/data/ask_agent/${path}`));

it('speaks to people who read charts, and leaves code and makers to GitHub (ADR 0198)', () => {
  for (const page of ['', 'about']) {
    expect(built(page)).not.toMatch(/built by|coding agent|see the code|source code|how to check|not a science/i);
    expect(built(page)).not.toMatch(/\[YOUR|\{\{/);
  }
  for (const page of PAGES) expect(built(page)).not.toMatch(/not a? ?science|\[YOUR|\{\{/i);
  // there it stands, in the first document anybody opens
  const { name, code } = JSON.parse(demo('owner.json'));
  expect(code).toBe(CODE);
  expect(doc('README.md')).toContain(`${name} set the goals and the rules and built it with AI coding agents`);
});

it('tells whoever wants to check it what to do, and each thing it sends them to is there', () => {
  const steps = doc('README.md').split('## Check it in three steps')[1]!.split('##')[0]!;
  expect(steps.match(/ \d\. \*\*/g)).toHaveLength(3);
  expect(steps).toContain('https://graha-gati.onrender.com/?example=1');
  expect(read('page/first.js')).toContain("'Details'");
  expect(read('src/ui/split/kundali.js')).toContain('What is sent with each question');
});

it('takes what it says of an exam from the file of that exam', () => {
  const newest = readdirSync('../evals/data/ask_agent/read')
    .filter((name) => saved(`read/${name}`).citations)
    .sort()
    .at(-1)!;
  const c = saved(`read/${newest}`).citations;
  expect(doc('docs/exams.md')).toContain(
    `Of the ${c.read} citations in the last exam, ${c['bears it out']} clearly bear out their sentence, ${c.loosely} loosely, and ${c['does not bear it out']} don't.`,
  );
  // the story of the gamblers belongs to the exam of 25 December, and not to "the last one"
  const then = saved('read/20261225T001529Z-claude-haiku-5-5-fresh.json');
  expect(doc('docs/lessons.md')).toContain(
    `In the exam of 25 December ${then.not_answered} questions got no answer, and ${then.not_answered_because_of_the_app} of them were lost in our own code`,
  );
});

it('shows the loop and the check as they are in the code', () => {
  const n = numbers() as Record<string, string>;
  for (const key of ['loop', 'check']) expect(read('../docs/lessons.md')).toContain(n[key]!);
  // and the team of agents against one, from the runs that decided it
  for (const said of n.versus!.split('. '))
    expect(doc('docs/lessons.md')).toContain(said.replace(' (claude-sonnet-5-6)', ''));
});

it('rounds a share once: 804 of 1,894 are 42.4%, not 42.5%', () => {
  const file = readdirSync('../evals/data/ask_agent/results')
    .filter((name) => name.endsWith('-planted-by-kind.json'))
    .sort()
    .at(-1)!;
  const kinds = saved(`results/${file}`).all_texts.now.ask.by_kind as Record<
    string,
    { found: number; planted: number }
  >;
  const lessons = doc('docs/lessons.md');
  const words = { sign: 'signs', house: 'houses', star: 'stars', motion: 'direct', date: 'dates of changes' };
  for (const [kind, word] of Object.entries(words))
    expect(lessons).toMatch(
      new RegExp(`${word} (?:\\([^)]*\\) )?${((100 * kinds[kind]!.found) / kinds[kind]!.planted).toFixed(1)}%`),
    );
});

it('shows the exam auditor, and also where it loses, with the numbers of its own table', () => {
  expect(doc('README.md')).toContain('](exam-auditor/README.md)');
  const lessons = doc('docs/lessons.md');
  const table = read('../exam-auditor/README.md').replaceAll('*', '');
  const row = (start: string) =>
    /\| (\d+ of \d+) \| (\d+ of \d+) \|/
      .exec(table.split('\n').find((line) => line.startsWith(`| ${start}`))!)!
      .slice(1)
      .map((cell) => cell.split(' of '));
  const [plain, plainWrong] = row('Claude (Haiku');
  const [agent, agentWrong] = row('The auditor');
  const [own, ownWrong] = row('Only what the auditor');
  expect(lessons).toContain(
    `found ${agent![0]} of ${agent![1]} faults and accused ${agentWrong![0]} of ${agentWrong![1]} sound exams`,
  );
  expect(plain![0]).toBe(plain![1]);
  expect(lessons).toContain(
    `Claude, simply asked, found all ${plain![1]} and accused ${plainWrong![0]} of ${plainWrong![1]}.`,
  );
  expect(ownWrong![0]).toBe('0');
  expect(lessons).toContain(`Its agent alone found ${own![0]} of ${own![1]} and accused none.`);
  expect(lessons).toContain('We published 63 of 72 for an early exam. Read again, 40 were right');
});

it('lets its name go when the words of the end scroll under it', () => {
  expect(demo('classic.css')).toMatch(/\.lp\.lp-end \.lp-mini \{[^}]*visibility: hidden/);
});
