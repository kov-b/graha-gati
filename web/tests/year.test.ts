// The panel for the year ahead: the page's own script against a stream like the server's.
import { readFileSync } from 'node:fs';

const SCRIPT = readFileSync('page/year.js', 'utf8');
const EVENTS = [
  { id: 'E1', day: '2027-01-10', kind: 'motion', graha: 'Mars', text: '10 January 2027: Mars turns retrograde in Leo' },
  { id: 'E2', day: '2027-08-02', kind: 'eclipse', graha: 'Sun', text: '2 August 2027: Total eclipse of the Sun' },
];
const READING = {
  headline: 'A quiet year',
  opening: 'Two themes run through it.',
  parts: [
    {
      area: 'work',
      title: 'Work',
      text: 'Venus is in the twelfth [c:abc123def456] <img src=x onerror=alert(1)>.\n\nSecond.',
      sources: [{ id: 'abc123def456', title: 'Brihat Jataka', chapter: 'X' }],
    },
  ],
  moments: [{ day: '2027-08-02', text: EVENTS[1]!.text, note: 'a time to rest.' }],
  events: EVENTS,
  left_out: ['Study and travel'],
  steps: ['The classical texts for “tenth lord”'],
  receipt: {
    checked: 18,
    positions: 21,
    corrected: true,
    requests: 9,
    input_tokens: 9000,
    output_tokens: 700,
    cost_usd: 0.00125,
    seconds: 8.6,
  },
  disclaimer: 'AI-generated.',
};
const said = (...events: [string, unknown][]) =>
  new Response(
    events.map(([kind, data]) => `event: ${kind}\ndata: ${JSON.stringify(data)}\n\n`).join(': still working\n\n'),
    {
      headers: { 'content-type': 'text/event-stream' },
    },
  );
const $ = (selector: string) => document.querySelector<HTMLElement>(selector)!;

const watching: MutationObserver[] = [];
const Observer = MutationObserver;

beforeEach(() => {
  // each test runs the page's script again: its watcher must not outlive the test
  vi.stubGlobal(
    'MutationObserver',
    class extends Observer {
      constructor(callback: MutationCallback) {
        super(callback);
        watching.push(this);
      }
    },
  );
  document.body.innerHTML = '<div id="kAsk"></div>';
  (window as unknown as Record<string, unknown>).__ggAskContext = () => 'CHART: withheld';
  new Function(SCRIPT)();
  document.dispatchEvent(new Event('DOMContentLoaded'));
});
afterEach(() => {
  watching.splice(0).forEach((w) => w.disconnect());
  vi.unstubAllGlobals();
});

it('sits under Ask, says what it sends and what it costs, and is put back when the app redraws', async () => {
  expect($('#kAsk').nextElementSibling!.id).toBe('yaYear');
  expect($('#yaYear').textContent).toContain('never your birth details');
  expect($('#yaYear').textContent).toContain('counts as three questions');
  document.body.innerHTML = '<div id="kAsk"></div>';
  await vi.waitFor(() => expect($('#kAsk').nextElementSibling?.id).toBe('yaYear'));
});

it('shows Claude at work, then the reading first, as text and never as markup', async () => {
  const fetch = vi.fn(async (_url: string, _init: RequestInit) =>
    said(
      ['events', { events: EVENTS }],
      ['step', { text: 'The classical texts for “tenth lord”' }],
      ['checking', {}],
      ['correcting', {}],
      ['reading', READING],
    ),
  );
  vi.stubGlobal('fetch', fetch);
  $('.ya-go').click();
  await vi.waitFor(() => expect($('.ya-reading')).toBeTruthy());
  expect(JSON.parse(String(fetch.mock.calls[0]![1].body))).toEqual({ chart: 'CHART: withheld' });
  expect($('.ya-out').firstElementChild!.className).toBe('ya-reading');
  expect($('.ya-headline').textContent).toBe('A quiet year');
  expect($('.ya-parts').textContent).toContain('twelfth [1] <img'); // shown as it was written
  expect(document.querySelector('.ya-reading img')).toBeNull();
  expect($('.ya-moments').textContent).toContain('A time to rest.');
  expect($('.ya-reading').textContent).toContain('did not pass the engine’s check: study and travel');
  expect($('.ya-how summary').textContent).toBe('Positions checked: 18 of 21, after a wrong one was put rightDetails');
  const stages = [...document.querySelectorAll<HTMLElement>('.ya-how .ya-work > li')];
  expect(stages.map((x) => x.dataset.state)).toEqual(['done', 'done', 'done', 'done']);
  expect(stages[1]!.textContent).toContain('tenth lord');
  expect(stages[2]!.textContent).toContain('Claude is writing it again');
  const dots = document.querySelectorAll<HTMLElement>('.ya-dot');
  dots[1]!.click();
  expect($('.ya-says').textContent).toBe(EVENTS[1]!.text);
});

it('says why there is no reading, and when Claude cannot be reached', async () => {
  vi.stubGlobal('fetch', async () =>
    said(['none', { reason: 'busy', text: 'Other readings are being written just now.' }]),
  );
  $('.ya-go').click();
  await vi.waitFor(() => expect($('.ya-out').textContent).toBe('Other readings are being written just now.'));
  vi.stubGlobal('fetch', async () => new Response('', { status: 502 }));
  $('.ya-go').click();
  await vi.waitFor(() => expect($('.ya-out').textContent).toContain('could not be reached'));
  await vi.waitFor(() => expect($('.ya-go').textContent).toBe('Write my year ahead'));
});
