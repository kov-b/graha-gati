// The numbers on the pages about the site, each from a result file or from the code itself. What is missing stops the build.
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const WEB = dirname(fileURLToPath(import.meta.url));
const PAGE = join(WEB, 'page');
const DATA = join(WEB, '..', 'evals', 'data');
const AI = join(WEB, '..', 'api', 'src', 'astroforge_api', 'ai');
const read = (...path) => readFileSync(join(...path), 'utf8');

/** The exam auditor's three locked rounds together: faults found of all, and sound exams accused of all, for each way of asking (exam-auditor/benchmark). */
function auditor() {
  const RESULTS = join(WEB, '..', 'exam-auditor', 'benchmark', 'results');
  const EXAMS = join(WEB, '..', 'exam-auditor', 'benchmark', 'exams');
  const sum = {};
  const add = (way, what, n, of) => {
    const [a, b] = sum[`${way}.${what}`] ?? [0, 0];
    sum[`${way}.${what}`] = [a + n, b + of];
  };
  for (const round of ['first', 'second', 'third']) {
    const file = (name) => JSON.parse(read(RESULTS, `2026-12-26-${round}`, `${name}.json`));
    const { ways } = file('result');
    for (const way of ['plain', 'agent']) {
      add(way, 'found', ways[way].faults_found.n, ways[way].faults_found.of);
      add(way, 'accused', ways[way].sound_exams_accused_wrongly.n, ways[way].sound_exams_accused_wrongly.of);
    }
    // only what the agent wrote down itself: each finding is saved with its author, and judged under a number made of its words
    const judged = file('judged');
    const known = JSON.parse(read(EXAMS, `${round}-locked-truth.json`));
    for (const [exam, asked] of Object.entries(file('locked-out').exams)) {
      if (!asked.agent) continue;
      const own = asked.agent.found
        .filter((f) => f.by === 'agent')
        .map((f) => judged[createHash('sha256').update(`${exam}|${f.says}`).digest('hex').slice(0, 10)]);
      if (known[exam].sound) add('own', 'accused', Number(own.some((v) => !v.true)), 1);
      else add('own', 'found', Number(own.some((v) => v.names_the_fault)), 1);
    }
  }
  return Object.fromEntries(Object.entries(sum).map(([k, [n, of]]) => [`auditor.${k}`, `${n} of ${of}`]));
}

/** Every answer of the version that is online to a question that was new, all exams of it together: whoever adds one can't leave out the worse one. The change that
 *  made this version names the folders; the next version has a name of its own. The README and docs/exams.md are held to the same (api/tests/test_documents.py) */
const ONLINE = '-ask_grounded';
function ofToday() {
  const COMPARED = join(DATA, 'ask_agent', 'compared');
  const rows = readdirSync(COMPARED)
    .filter((n) => n.endsWith(ONLINE))
    .sort()
    .flatMap((n) => {
      const files = readdirSync(join(COMPARED, n)).filter((f) => /^result.*\.json$/.test(f));
      const whole = files.map((f) => JSON.parse(read(COMPARED, n, f))).filter((r) => r.versions.with && !r.not_read);
      if (!whole.length) throw new Error(`${n}: no result in which every answer was read`);
      return whole[0].rows.filter((r) => r.version === 'with');
    });
  const right = (r) => r.read.reply.trim().toLowerCase() === 'yes';
  return {
    'today.answers': rows.length,
    'today.right': rows.filter(right).length,
    'today.false': rows.filter((r) => r.read.false.length).length,
  };
}

export function numbers() {
  const DECISIONS = join(DATA, 'decisions');
  const records = readdirSync(DECISIONS)
    .filter((n) => n.endsWith('.json'))
    .sort()
    .map((n) => JSON.parse(read(DECISIONS, n)));
  const plain = records.filter((r) => r.decision === 'accepted' && !r.inputs?.model).at(-1);
  const AGENT = join(DATA, 'ask_agent', 'results');
  // a run whose kept answers were judged again by stricter rules counts by those (ADR 0137)
  const judgedAgain = Object.fromEntries(
    readdirSync(join(AGENT, '..', 'regraded'))
      .sort()
      .map((n) => JSON.parse(read(AGENT, '..', 'regraded', n)))
      .filter((r) => !r.as_now) // what today's code would make of it was not measured in the run
      // a later, stricter look may lower what came out of an exam. Rules corrected after the answers were seen may not raise it (ADR 0142)
      .map((r) => [r.run, { passed: Math.min(r.passed, r.passed_then), passed_then: r.passed_then }]),
  );
  const runs = readdirSync(AGENT)
    .filter((n) => n.endsWith('.json'))
    .sort()
    .map((n) => {
      const run = JSON.parse(read(AGENT, n));
      return { ...run, ...judgedAgain[n], file: n };
    })
    .filter((run) => run.rows); // a measurement of the check lies there too
  // the site runs without thinking; a run with it was a comparison (ADR 0137)
  const agent = runs.filter((r) => !r.fresh && r.form !== true && r.thinking !== 'adaptive').at(-1);
  const fresh = runs.filter((r) => r.fresh).at(-1);
  const day = (iso) =>
    new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
  const onClaude = [];
  if (agent)
    onClaude.push(
      `On questions we had worked with, ${agent.passed} of ${agent.scenarios} answers of the agent above passed our automatic rules ` +
        `(${agent.model}, ${day(agent.at)}), with a median of ${agent.median_seconds} s.`,
    );
  if (fresh) {
    // the rules know only the mistakes they were written for, so every answer of that exam was read as well (ADR 0139, 0141, 0142)
    const found = JSON.parse(read(AGENT, '..', 'read', fresh.file));
    // what the app's own look for people in danger took for one
    const helplines = found.no_good_answer.filter(
      (r) => r.by === 'the app' && fresh.rows[r.row].outcome === 'refused',
    ).length;
    const [first, second] = runs.filter((r) => r.fresh).slice(-3);
    onClaude.push(
      `On new questions, written by an agent that had seen no code, ${fresh.passed} of ${fresh.scenarios} passed them in the last exam ` +
        `(${day(fresh.at)}), after ${second.passed} and ${first.passed} in the two before. Then every answer was read beside its chart. In the last exam the ` +
        `reply to the question itself was right in ${found.reply_to_the_question_right} of ${found.answers}, and in ${found.with_something_false} answers ` +
        `something was false. ${found.not_answered} questions got no good answer, ${found.not_answered_because_of_the_app} of them because of our own code: ${helplines} got ` +
        `the helplines, and nobody was in danger. The readers were fresh Claude sessions that had seen no code.`,
    );
  }
  // the agent loop as it is in the code, without its bookkeeping: each line shown must still be there
  const LOOP = [
    'request = self._request(system + tools.rules, messages, max_tokens) | {"tools": tools.specs}',
    'for round_ in range(tools.max_rounds + 1):',
    '    if round_ == tools.max_rounds or self._clock() - began > self.LOOP_SECONDS:',
    '        request["tool_choice"] = {"type": "none"}',
    '    r = self._send(request)',
    '    calls = [b for b in r.content if b.type == "tool_use"]',
    '    if r.stop_reason != "tool_use" or not calls:',
    '        break',
  ];
  const provider = read(AI, 'provider.py');
  for (const line of LOOP) if (!provider.includes(line.trim())) throw new Error(`the agent loop has changed: ${line}`);
  const loop = [
    ...LOOP,
    '    results = [tool_result(call.id, tools.run(call.name, call.input)) for call in calls]',
    '    request["messages"] += [assistant(r.content), user(results)]',
  ].join('\n');
  // the team of agents against one alone (ADR 0131): the runs that decided it (ADR 0134). The first run's check still raised many
  // false alarms, and it is left out for that
  const RUNS = join(DATA, 'ask_agent', 'year_ahead');
  const versusRuns = ['20261222T222352Z', '20261222T224127Z'].map((at) =>
    JSON.parse(read(RUNS, `${at}-claude-haiku-5-5.json`)),
  );
  const pairs = versusRuns.flatMap((r) => r.rows).filter((r) => r.team.shown && r.alone.shown);
  const every = versusRuns.flatMap((r) => r.rows);
  const alone = (one, other) => every.filter((r) => r[one].shown && !r[other].shown).length;
  if (alone('alone', 'team')) throw new Error('numbers.mjs: say that a reading of the single agent stood alone too');
  const won = (who) => pairs.filter((r) => r.verdict === who).length;
  const mean = (who, what) =>
    versusRuns.reduce((sum, r) => sum + r.means[who][what] * r.charts, 0) /
    versusRuns.reduce((n, r) => n + r.charts, 0);
  const usd = (x) => `US$${x.toFixed(4)}`;
  const versus =
    `Where both readings could be shown (${pairs.length} pairs), a blind judge (${versusRuns[0].judge}) preferred the single agent ${won('alone')} times and the team ` +
    `${won('team')} time${won('team') === 1 ? '' : 's'}, and could not decide ${won('tie')} times. In ${alone('team', 'alone')} more, only the team had anything left to show after the check. A reading by the team cost ${usd(mean('team', 'cost_usd'))}, by one ` +
    `agent ${usd(mean('alone', 'cost_usd'))}.`;
  // and what happens to the answer (ADR 0130)
  const CHECK = [
    'asks = premise.decide(asked.question, chart)',
    'said, report = check(c.text, chart, asks=asks)',
    'to_put_right(c.text, messages[-1].content, tools, report.wrong, asks.plain)',
    'if what:',
    '    again = self._correct(system, [*messages, *looked_up(tools)], c.text, "\\n\\n".join(what))',
    '    if again is not None:',
    '        second = for_the_reader(again.completion, c.text)',
    '        now = check(second.text, chart, asks=asks)',
    '        # it argues with the request, or falls into the language of the question, and nobody can be shown that: the first one stands',
    '        if wording.to_us(second.text) or foreign or spoilt:',
    'if said and said[0].check == "facts" and (rest := rest_of(c.text, chart, asks)):',
    '    c, out = replace(c, text=rest.text), rest.left_out + dropped',
    '    return Written(c, [], rest.report, results, out, rest.by_engine)',
  ];
  const publicAsk = read(AI, 'public.py');
  for (const line of CHECK)
    if (!publicAsk.includes(line.trim())) throw new Error(`the answer's check has changed: ${line}`);
  const CLAIMS = join(DATA, 'ask_agent', 'claims', 'results');
  // on what Claude itself wrote (--real, ADR 0136), the mistakes the first check found
  const firstRun = readdirSync(CLAIMS)
    .filter((n) => n.startsWith('before-real-'))
    .sort()
    .at(-1);
  const before = JSON.parse(read(CLAIMS, firstRun));
  // on texts written after it was finished (ADR 0137), each of its alarms read one by one
  const judged = JSON.parse(read(CLAIMS, '..', 'judged-alarms-last-exam.json')).alarms;
  // one wrong word at a time, by kind, the check of today (ADR 0139)
  const planted = readdirSync(AGENT)
    .filter((n) => n.endsWith('-planted-by-kind.json'))
    .sort()
    .at(-1);
  const kinds = JSON.parse(read(AGENT, planted)).all_texts.now.ask;
  // who runs it and how to reach them (ADR 0133). Without an address, the pages send people to the issues of the code
  const owner = JSON.parse(read(PAGE, 'owner.json'));
  if (owner.email && !owner.name) throw new Error('owner.json: an address without a name');
  // what is said of an exam comes from the reading of that exam (it had been typed, and spoke of the one before)
  const READ = join(DATA, 'ask_agent', 'read');
  const readings = readdirSync(READ)
    .sort()
    .map((name) => JSON.parse(read(READ, name)));
  const cited = readings.filter((r) => r.citations).at(-1).citations;
  const christmas = readings.find((r) => r.run.startsWith('20261225'));
  const believed = JSON.parse(read(AGENT, '20261223T155535Z-claude-haiku-5-5-fresh.json'));
  const really = JSON.parse(
    read(AGENT, '..', 'regraded', '20261223T155535Z-claude-haiku-5-5-fresh-on-20261224T054628Z.json'),
  );
  return {
    ...plain.metrics,
    rounds: /^MAX_ROUNDS: Final = (\d+)$/m.exec(read(AI, 'ask_tools.py'))[1],
    date: day(plain.at),
    claude: onClaude.join(' ') || 'not measured yet. The numbers above are not Claude’s.',
    by: owner.name ? `By ${owner.name}. ` : '',
    run: owner.name ? `, run by ${owner.name}` : '',
    contact: owner.email ? `write to ${owner.email}` : `open an issue at ${owner.code.replace('https://', '')}`,
    code: owner.code,
    ...auditor(),
    'exam.believed': `${believed.passed} of ${believed.scenarios}`,
    'exam.really': really.passed,
    'cite.read': cited.read,
    'cite.yes': cited['bears it out'],
    'cite.loosely': cited.loosely,
    'cite.no': cited['does not bear it out'],
    ...ofToday(),
    'christmas.none': christmas.not_answered,
    'christmas.ours': christmas.not_answered_because_of_the_app,
    updated: day(owner.updated),
    d3celestial: read(PAGE, 'd3-celestial-LICENSE.txt').trim(), // BSD-3-Clause: the whole notice goes with the stars
    loop,
    check: CHECK.join('\n'),
    versus,
    'real.first': before.found_share,
    // worked out here: the file's shares are rounded, and rounding twice made 42.5% of 42.4%
    'kind.now': kinds.found / kinds.planted,
    ...Object.fromEntries(Object.entries(kinds.by_kind).map(([k, v]) => [`kind.${k}`, v.found / v.planted])),
    alarms: judged.length,
    'alarms.real': judged.filter((a) => a.real).length,
  };
}
