// The first visit: what a stranger reads and presses, held to what the site really does.
import { readFileSync } from 'node:fs';

const read = (name: string) => readFileSync(`page/${name}`, 'utf8');
const [DEMO, FIRST, ASK] = [read('demo.js'), read('first.js'), read('ask.js')];
const STATE = 'graha-gati:v2';
const WORDS = /<div class="fv" id="firstView">[^]*?\n<\/div>/.exec(read('index.html'))![0];
const FRONT = `<section id="land"><div id="landPin"><div id="landStage">${WORDS}<div id="landWheel"></div><div id="landHero">The sky</div></div></div></section>`;
const BOX =
  '<header id="top"></header><div id="kAsk"><div id="kAskLog"></div><div class="k-seeds"></div><button id="kAskSend">Ask</button></div>';
const QUESTION = 'What does my chart say about my work, in plain words?';

const $ = (selector: string) => document.querySelector<HTMLElement>(selector)!;
const kept = () => JSON.parse(sessionStorage.getItem(STATE)!);
const run = (script: string) => new Function(script)();
/** the end of an answer as ask.js writes it, and the page shows it */
const made = new Function(`var MADE = ''; ${/function made\(r\) \{[\s\S]*?\n {2}\}/.exec(ASK)![0]}; return made;`)();
const receipt = {
  checked: 9,
  positions: 11,
  corrected: false,
  left_out: 0,
  requests: 1,
  input_tokens: 2600,
  output_tokens: 52,
  seconds: 2,
};
const answer = (text: string, r: object = receipt) =>
  `<div class="k-msg"><div class="who">Claude</div><div class="bd"><p><i>Looked up: The sky on 20 Feb 2027</i></p>` +
  `<p>${text}</p><p><i>How this was made: ${made(r).slice(0, -1)}</i></p><p><i>AI-generated.</i></p></div></div>`;

const scrolled = vi.fn();
const watching: MutationObserver[] = [];
const Observer = MutationObserver;
const asked: string[] = [];
const hear = (event: Event) => {
  const seed = (event.target as HTMLElement).closest<HTMLElement>('[data-ask-seed]');
  if (seed) asked.push(seed.dataset.askSeed!); // what the page does with such a button: it asks
};

beforeEach(() => {
  vi.stubGlobal(
    'MutationObserver',
    class extends Observer {
      constructor(callback: MutationCallback) {
        super(callback);
        watching.push(this);
      }
    },
  );
  sessionStorage.clear();
  asked.length = 0;
  document.addEventListener('click', hear);
  window.scrollTo = scrolled as typeof window.scrollTo;
  scrolled.mockClear();
});
afterEach(() => {
  watching.splice(0).forEach((w) => w.disconnect());
  document.removeEventListener('click', hear);
  history.replaceState(null, '', '/');
  vi.unstubAllGlobals();
});

/** the page as it opens at an address, with the demo's own scripts */
function open(address: string, body: string) {
  watching.splice(0).forEach((w) => w.disconnect());
  history.replaceState(history.state, '', address);
  document.body.innerHTML = body;
  run(DEMO);
  run(FIRST);
}
/** the press, without leaving the page: the test has only one */
function press() {
  const ask = $('.fv-ask');
  ask.addEventListener('click', (event) => event.preventDefault(), { once: true });
  ask.click();
}

it('shows everything to whoever comes first, and keeps what somebody chose in Settings', () => {
  open('/', FRONT);
  expect(kept()).toEqual({ level: 3 });
  // what somebody has chosen stays
  sessionStorage.setItem(STATE, JSON.stringify({ level: 1, theme: 'light' }));
  open('/', FRONT);
  expect(kept()).toEqual({ level: 1, theme: 'light' });
});

it('has its first words in the page itself, and the question on the button is the one that is asked', () => {
  open('/', FRONT);
  expect($('.fv-q').textContent).toBe(QUESTION);
  expect(FIRST).toContain(`var QUESTION = '${QUESTION}'`);
  // no cover over them for a first visit; whoever comes back to a chart sees the cover until it is drawn
  expect(document.documentElement.classList.contains('first-visit')).toBe(true);
  document.documentElement.classList.remove('first-visit');
  sessionStorage.setItem(STATE, JSON.stringify({ level: 1, mode: 'kundali' }));
  open('/', FRONT);
  expect(document.documentElement.classList.contains('first-visit')).toBe(false);
});

it('fetches the stars when the page stands, and the towns when somebody looks for one', () => {
  vi.useFakeTimers();
  document.body.innerHTML = '<input id="n-city" /><p>words</p>';
  const scripts = () => [...document.body.querySelectorAll('script')].map((s) => s.getAttribute('src'));
  run(read('late.js')); // the page stands already
  vi.runAllTimers();
  expect(scripts()).toEqual(['/js/sky-textures.js', '/js/stars.js']);
  $('p').dispatchEvent(new Event('pointerover', { bubbles: true }));
  expect(scripts()).toHaveLength(2);
  const field = $('#n-city') as HTMLInputElement;
  field.focus();
  field.dispatchEvent(new FocusEvent('focusin', { bubbles: true }));
  field.dispatchEvent(new FocusEvent('focusin', { bubbles: true }));
  expect(scripts()).toEqual(['/js/sky-textures.js', '/js/stars.js', '/js/places.js']); // once
  // somebody has typed before the towns were there: their search runs again
  field.value = 'Hyder';
  const again = vi.fn();
  field.addEventListener('input', again);
  document.body.querySelector('script[src*=places]')!.dispatchEvent(new Event('load'));
  expect(again).toHaveBeenCalledOnce();
  vi.useRealTimers();
});

it('lets the stars wait on a phone until somebody touches the page, and not for whoever asks', () => {
  vi.useFakeTimers();
  vi.stubGlobal('matchMedia', () => ({ matches: true }));
  document.body.innerHTML = '<div id="firstView"><a class="fv-ask" href="#">Ask</a></div><p>words</p>';
  const scripts = () => document.body.querySelectorAll('script').length;
  const first = $('#firstView');
  first.getClientRects = () => [1] as unknown as DOMRectList; // it is there to see
  run(read('late.js'));
  vi.runAllTimers();
  expect(scripts()).toBe(0);
  $('.fv-ask').dispatchEvent(new Event('pointerdown', { bubbles: true }));
  expect(scripts()).toBe(0);
  $('p').dispatchEvent(new Event('pointerdown', { bubbles: true }));
  $('p').dispatchEvent(new Event('click', { bubbles: true }));
  expect(scripts()).toBe(2); // once
  document.body.innerHTML = '<div id="firstView"></div>'; // somebody comes back to their sky: the first view is hidden
  run(read('late.js'));
  vi.runAllTimers();
  expect(scripts()).toBe(2);
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

it('asks a beginner for four things, and nobody is born on 1 January 1990 by accident', () => {
  // both fields of a new person's form are empty
  const form = readFileSync('src/ui/split/core.js', 'utf8');
  for (const id of ['n-date', 'n-time'])
    expect(form).toMatch(new RegExp(`id="${id}"[^\\n]*?value="\\$\\{!st\\.natalNew && S\\.natal \\? `));
  const fields = ['date', 'time', 'city', 'lat', 'lon', 'tz', 'label', 'grade', 'src', 'clk'];
  open(
    '/',
    `<div id="natalForm">${fields.map((f) => `<div class="field"><input id="n-${f}" /></div>`).join('')}</div>`,
  );
  const more = $('.demo-more');
  expect(more.textContent).toBe('Town not in the list? Coordinates and more');
  more.click();
  expect($('#natalForm').classList.contains('all')).toBe(true);
  expect(read('demo.css')).toContain('.field:has(#n-lat, #n-lon, #n-tz, #n-grade, #n-src, #n-clk)');
});

it('shows the day under "Today in the sky" before a half is chosen', () => {
  expect(read('first.css')).toMatch(/body\.mode-choose\.front #pstrip \{\s*display: grid !important;/);
});

it('says to people who read charts what they get, and what asking the AI means, beside the button that asks', () => {
  open('/', FRONT);
  const view = $('#firstView');
  expect(view.querySelector('h1')!.textContent).toBe('The numbers behind the reading.');
  const words = view.textContent!.replace(/\s+/g, ' ');
  for (const said of [
    'to the second of arc',
    'sixteen divisional charts',
    'from 1900 to 2100',
    'They stay in your browser',
  ])
    expect(words).toContain(said);
  expect(words).toContain('By asking, you confirm that you are 18 or over and accept the terms');
  expect(words).toContain('is sent to Anthropic, whose AI answers it (privacy)');
  expect(words).not.toMatch(/science|coding|check it|see the code/i);
  const links = [...view.querySelectorAll('a')].map((a) => a.getAttribute('href'));
  expect(links).toEqual([
    '/?birth=1', // the two doors come first
    '/?open=now',
    '/?example=chart',
    '/?sky=1',
    '/?open=now',
    '/?example=1',
    '/terms/',
    '/privacy/',
  ]);
});

it('has a row for each of the nine planets in its first table, which the engine fills', () => {
  open('/', FRONT);
  const rows = [...document.querySelectorAll<HTMLElement>('#fvNow tbody tr')];
  expect(rows.map((row) => row.dataset.g)).toEqual('Sun Moon Mars Mercury Jupiter Venus Saturn Rahu Ketu'.split(' '));
  for (const row of rows) expect(row.querySelector('th')!.textContent).toBe(row.dataset.g);
  expect($('#fvNow [data-rd="sky-copy"]').textContent).toBe('Copy');
});

it('asks after a press on the page, once, and never because of an address', () => {
  open('/?example=1', BOX); // a link somebody sent, or a robot that opens it
  expect(asked).toEqual([]);
  open('/', FRONT);
  press();
  open('/?example=1', BOX);
  expect(asked).toEqual([QUESTION]);
  open('/', BOX); // the reload
  expect(asked).toEqual([QUESTION]);
});

it('brings the question to the top of the window, for its answer to have the room below', async () => {
  open('/', FRONT);
  press();
  open('/?example=1', BOX);
  await vi.waitFor(() => expect(scrolled).toHaveBeenCalledWith({ top: -12, behavior: 'smooth' }));
});

it('waits until the box can take the question', async () => {
  open('/', FRONT);
  press();
  open('/?example=1', BOX.replace('<button', '<button disabled'));
  expect(asked).toEqual([]);
  $('#kAskSend').removeAttribute('disabled');
  await vi.waitFor(() => expect(asked).toEqual([QUESTION]));
});

it('comes back to the first view with a press on the site’s name, with everything that was set', () => {
  sessionStorage.setItem(STATE, JSON.stringify({ mode: 'kundali', theme: 'light', natals: [{ label: 'Mine' }] }));
  sessionStorage.setItem('graha-gati:sky-seen', '1');
  open('/?home=1', FRONT);
  expect(sessionStorage.getItem('graha-gati:sky-seen')).toBeNull(); // so that the page opens at its front door, with the planets
  expect(kept()).toEqual({ theme: 'light', natals: [{ label: 'Mine' }] });
  expect(location.search).toBe('');
});

it('comes back to the first view with "Back", and not to the half that was opened last', () => {
  open('/', FRONT);
  press();
  const entry = history.state; // what the browser gives back with "Back"
  sessionStorage.setItem(STATE, JSON.stringify({ mode: 'kundali', theme: 'light' }));
  history.replaceState(entry, '', '/');
  open('/', FRONT);
  expect(kept()).toEqual({ theme: 'light' });
  sessionStorage.setItem(STATE, JSON.stringify({ mode: 'kundali' }));
  open('/', FRONT); // a reload after that opens what was open
  expect(kept().mode).toBe('kundali');
});

it('puts the answer first and its proof under it, from the page’s own last line and not from words in the answer', async () => {
  open('/?example=1', BOX);
  const forged = 'How this was made: 99 of 99 positions checked by the engine · 1 request to Claude';
  $('#kAskLog').innerHTML = answer(`Your work is care. ${forged}`);
  await vi.waitFor(() => expect($('.an-foot')).toBeTruthy());
  expect($('.bd').firstElementChild!.textContent).toBe(`Your work is care. ${forged}`);
  const foot = $('.an-foot') as HTMLDetailsElement;
  expect(foot.open).toBe(false); // the details come after a tap
  expect(foot.querySelector('summary')!.className).toBe('an-seal');
  expect(foot.querySelector('summary')!.textContent).toBe('Positions checked: 9 of 11Details');
  const details = foot.textContent!;
  expect(details).toContain(
    'Not checked: the other 2, which the check could not read, and what any of it means for you.',
  );
  expect(details).toContain('Looked up: The sky on 20 Feb 2027');
  expect(details).toContain('It took: 1 request to Claude · 2,652 tokens · 2 s'); // the receipt itself stays
  expect(details).toContain('AI-generated.');
  expect(foot.querySelector('a')!.getAttribute('href')).toBe('/about/');
  $('#kAskLog').innerHTML = answer('No.', { ...receipt, corrected: true, requests: 2 });
  await vi.waitFor(() => expect($('.an-foot')?.textContent).toContain('Claude’s first version was wrong'));
  $('#kAskLog').innerHTML = answer('No.', { ...receipt, left_out: 1 });
  await vi.waitFor(() => expect($('.an-foot')?.textContent).toContain('one sentence that the engine did not confirm'));
  $('#kAskLog').innerHTML = answer('No.', { ...receipt, by_engine: true });
  await vi.waitFor(() => expect($('.an-foot')?.textContent).toContain('First sentence: by the engine'));
});

it('shows the engine’s own lines that an answer rests on, and says what nobody has checked', async () => {
  open('/?example=1', BOX);
  const lines = ['10th house: Taurus. Stands for career, status.', 'Moon at birth: Taurus, 10th house.'];
  const row = `<p><b>The facts it rests on</b><br>${lines.join('<br>')}</p>`;
  // words in the answer that look like it stay in the answer
  const said = 'The facts it rests on: none, says the answer.';
  $('#kAskLog').innerHTML = answer(said).replace('<p><i>How this was made', `${row}<p><i>How this was made`);
  await vi.waitFor(() => expect($('.an-facts')).toBeTruthy());
  const box = $('.an-facts') as HTMLDetailsElement;
  expect(box.open).toBe(false);
  expect(box.querySelector('summary')!.textContent).toBe('The facts it rests on: 2');
  expect([...box.querySelectorAll('li')].map((li) => li.textContent)).toEqual(lines);
  expect(box.textContent).toContain('Whether its words follow from them, only a reader can say');
  expect($('.bd').firstElementChild!.textContent).toBe(said);
  expect($('.bd').querySelectorAll(':scope > p')).toHaveLength(1);
  expect($('.an-foot').nextElementSibling).toBe(box); // under the check
  $('#kAskLog').innerHTML = answer('No.');
  await vi.waitFor(() => expect($('.an-foot')).toBeTruthy());
  expect($('.an-facts')).toBeNull();
});

it('puts no seal on an answer in which there was nothing to check', async () => {
  open('/?example=1', BOX);
  $('#kAskLog').innerHTML = answer('Hello.', { ...receipt, checked: 0, positions: 0 });
  await vi.waitFor(() => expect($('.an-foot')).toBeTruthy());
  expect($('.an-foot').textContent).toContain('names no place of a planet');
  expect($('.an-foot summary').textContent).toBe('How this was madeDetails');
  expect($('.an-seal')).toBeNull();
});

it('leaves a fixed reply for somebody in danger as it is: nothing in it is folded away', async () => {
  open('/?example=1', BOX);
  const reply = '<p>You matter. Please talk to somebody now.</p><p>Tele-MANAS 14416 · 988</p>';
  $('#kAskLog').innerHTML = `<div class="k-msg"><div class="who">Claude</div><div class="bd">${reply}</div></div>`;
  await new Promise((done) => setTimeout(done, 20));
  expect($('.bd').innerHTML).toBe(reply);
});

it('tells a screen reader the answer and that it was checked, and goes on from there after a press', async () => {
  open('/?example=1', `${BOX}<p id="kSays"></p>`);
  $('#kAskLog').innerHTML = answer('Your 10th house is Taurus.');
  await vi.waitFor(() => expect($('#kSays').textContent).toBe('Your 10th house is Taurus. Positions checked: 9 of 11'));
  expect(document.activeElement).toBe($('.bd'));
  // whoever types is not taken out of the box
  const box = document.createElement('input');
  document.body.append(box);
  box.focus();
  $('#kAskLog').innerHTML = answer('Your 1st house is Leo.');
  await vi.waitFor(() => expect($('#kSays').textContent).toContain('Leo'));
  expect(document.activeElement).toBe(box);
});

it('explains the words an answer uses, and only those', async () => {
  open('/?example=1', BOX);
  $('#kAskLog').innerHTML = answer('Venus is exalted in your 12th house.');
  await vi.waitFor(() => expect($('.an-words')).toBeTruthy());
  expect([...document.querySelectorAll('.an-words dt')].map((term) => term.textContent)).toEqual([
    'House',
    'Exalted, debilitated',
  ]);
});

it('opens an empty form for one’s own birth, also beside a chart that is there already', async () => {
  open('/?birth=1', '<div id="natalForm"><div class="field"><input id="n-label" /></div></div>');
  expect(kept().mode).toBe('kundali');
  expect(location.search).toBe(''); // a reload opens what was open, and no new form
  const pressed: string[] = [];
  const note = (event: Event) => pressed.push((event.target as HTMLElement).id);
  document.addEventListener('click', note);
  open('/?example=1', BOX);
  open('/?birth=1', '<button id="add" data-k-add></button>'); // the page's own way to a new form
  document.body.append(document.createElement('hr')); // drawn again: not a second time
  await new Promise((done) => setTimeout(done, 20));
  document.removeEventListener('click', note);
  expect(pressed).toEqual(['add']);
  expect(kept().natals).toHaveLength(1); // nothing is lost
});

it('shows the way to one’s own chart under the made-up one only', () => {
  open('/?example=1', BOX);
  expect($('.k-seeds .fv-own a').getAttribute('href')).toBe('/?birth=1');
  const state = kept();
  state.natals[0].h = 18;
  sessionStorage.setItem(STATE, JSON.stringify(state));
  open('/', BOX);
  expect($('.k-seeds .fv-own')).toBeNull();
});

it('opens the example at the AI, or at the chart itself for whoever came for that', () => {
  open('/?example=1', BOX);
  expect(location.search).toBe('?open=k%3AkAsk');
  open('/?example=chart', BOX);
  expect(location.search).toBe('?open=k%3AkOverview');
  expect(asked).toEqual([]);
});

it('opens the made-up chart beside what the visitor already has, and in their colours', () => {
  const mine = { label: 'Mine', y: 2001 };
  sessionStorage.setItem(STATE, JSON.stringify({ theme: 'light', natals: [mine], natalIdx: 0, mode: 'transits' }));
  open('/?example=1', BOX);
  open('/?example=1', BOX); // pressed twice: one made-up chart
  expect(kept().natals.map((n: { label: string }) => n.label)).toEqual(['Mine', 'A made-up person']);
  expect(kept()).toMatchObject({ natalIdx: 1, natal: { label: 'A made-up person' }, theme: 'light' });
});

it('says of an answer that could not be checked just that, and not "the other 3"', async () => {
  open('/?example=1', BOX);
  $('#kAskLog').innerHTML = answer('Your 10th house is about work.', { ...receipt, checked: 0, positions: 3 });
  await vi.waitFor(() => expect($('.an-foot')).toBeTruthy());
  expect($('.an-foot summary').textContent).toBe('Positions not checked: the check could not read themDetails');
  expect($('.an-foot').textContent).toContain(
    'Not checked: the 3 places of planets in it, which the check could not read',
  );
  expect($('.an-foot').textContent).not.toMatch(/0 of 3|the other/);
});

it('shows no tour to somebody who came to ask', () => {
  sessionStorage.setItem(STATE, JSON.stringify({ mode: 'kundali', natal: { label: 'Mine' } }));
  open('/?open=k%3AkAsk', BOX);
  expect(kept()).toMatchObject({ natal: { label: 'Mine' }, guide: { transits: true, kundali: true } });
});

/** the service as it answers: a wish to die, and each question that comes with one, gets the same reply (public.py, public_router.py) */
function box() {
  type Turn = { role: string; content: string };
  const sent: { question: string; history: Turn[] }[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn((_: string, init: { body: string }) => {
      const body = JSON.parse(init.body) as (typeof sent)[number];
      sent.push(body);
      const danger = [body.question, ...body.history.map((t) => t.content)].includes('a wish');
      const reply = {
        answer: danger ? 'whom to call' : 'a reading',
        outcome: danger ? 'refused' : 'answered',
        sources: [],
        steps: [],
        keep_question: danger,
      };
      return Promise.resolve(new Response(JSON.stringify(reply), { headers: { 'content-type': 'application/json' } }));
    }),
  );
  (window as unknown as Record<string, unknown>).__ggAskContext = () => 'CHART';
  let talk: Turn[] = [];
  /** the page is loaded anew: the box is empty, and the tab keeps what it kept */
  const load = () => {
    talk = [];
    document.body.innerHTML = '<div id="kAsk"><button id="kAskClear">Clear</button></div>';
    run(ASK);
  };
  const say = async (content: string) => {
    const { claude } = window as unknown as {
      claude: { use: (n: string) => Promise<(t: Turn[]) => Promise<{ text: string }>> };
    };
    const ask = await claude.use('sample');
    talk.push({ role: 'user', content });
    const { text } = await ask([{ role: 'user', content: 'rules CHART' }, ...talk]);
    talk.push({ role: 'assistant', content: text });
    return text;
  };
  const clear = () => {
    document.getElementById('kAskClear')!.click();
    talk = [];
  };
  return { sent, load, say, clear };
}

it('sends a wish to die back with every later question, however long the talk gets, until Clear is pressed', async () => {
  sessionStorage.clear();
  const { sent, load, say, clear } = box();
  load();
  await say('a wish');
  // each of these gets whom to call as well. The last of them went back in place of the wish, and the eighth was answered (ADR 0158)
  for (let i = 0; i < 12; i++) expect(await say(`question ${i}`)).toContain('whom to call');
  for (const { history } of sent.slice(1)) {
    expect(history.filter((t) => t.content === 'a wish')).toHaveLength(1);
    expect(history.length).toBeLessThanOrEqual(10);
  }
  clear();
  expect(await say('a new talk')).toContain('a reading');
  expect(sent.at(-1)!.history).toEqual([]);
});

it('goes on so after the page is loaded anew, and says how to go on', async () => {
  sessionStorage.clear();
  const { sent, load, say, clear } = box();
  load();
  expect(await say('a question')).not.toContain('press Clear');
  const reply = await say('a wish');
  expect(reply).toBe('whom to call\n\nWhen you want to go on, press Clear.');
  load();
  expect(await say('Where is Venus?')).toContain('press Clear');
  expect(sent.at(-1)!.history).toEqual([{ role: 'user', content: 'a wish' }]);
  clear();
  load();
  expect(await say('Where is Venus?')).toContain('a reading');
});

// On a slow phone the words of the loading screen stand for seconds. They were still those of an older version
it('says while it loads what the page then is, and nothing about the AI', () => {
  const styles = readFileSync('page/classic.css', 'utf8');
  const waiting = /html\.lp-boot::after \{ content: "([^"]+)"/.exec(styles)![1]!;
  expect(readFileSync('src/ui/split/launch-page.js', 'utf8')).toContain(waiting);
  expect(waiting).not.toMatch(/claude|\bAI\b|code/i);
});

it('has the same names while it loads as when it is finished', () => {
  const plain = JSON.parse(readFileSync('src/ui/words/plain.json', 'utf8')) as Record<string, string>;
  const words = [...read('index.html').matchAll(/data-tr="([^"]+)">([^<]+)</g)];
  expect(words.length).toBeGreaterThan(20);
  for (const [, name, shown] of words) expect(shown, name).toBe(plain[name!] ?? shown);
  expect(read('index.html')).not.toMatch(/My transits|aria-label="(?:Transits|Kundali)"/);
});
