// The first visit (ADR 0138, 0146): a stranger reads what they get here, presses one question and sees a checked answer. It draws the
// words beside the sky's wheel, asks that question on the made-up chart, and folds away under each answer how it was made. The answer
// itself, its check and the receipt are Ask's own (ask.js).
(function () {
  'use strict';
  // what somebody would really ask; nothing in it is refused or answered without Claude (tests/test_premise.py holds it to that).
  // The same words stand on the button (index.html)
  var QUESTION = 'What does my chart say about my work, in plain words?';
  /** words an astrologer's answer can't do without, for whoever has not met them: shown under an answer that uses them */
  var WORDS = [
    [
      'House',
      /\bhouses?\b/i,
      'one of twelve areas of life. The 1st is yourself, the 4th home, the 7th your partner, the 10th work.',
    ],
    [
      'Ruler or lord',
      /\b(?:lords?|rulers?|ruled by|rules)\b/i,
      'the planet a sign belongs to. It speaks for the house that the sign stands in.',
    ],
    [
      'Ascendant',
      /\b(?:ascendant|lagna|rising)\b/i,
      'the sign that was coming up in the east when you were born. It is your 1st house.',
    ],
    ['Aspect', /\baspect(?:s|ed|ing)?\b/i, 'a planet also looks at houses other than its own, and has a say there.'],
    [
      'Exalted, debilitated',
      /\b(?:exalt|debilitat)/i,
      'in the sign where tradition finds this planet strongest, or weakest.',
    ],
    ['Combust', /\bcombust/i, 'so close to the Sun that it can’t be seen. Tradition calls it weakened.'],
    ['Retrograde', /\bretrograde\b/i, 'seen from the Earth it moves backward for some weeks.'],
    [
      'Period',
      /\b(?:major|sub-)[ -]?period|\bperiods?\b|\bdasha\b/i,
      'tradition gives each stretch of a life to one planet (dasha), and parts of it to the others.',
    ],
    [
      'Rahu and Ketu',
      /\b(?:Rahu|Ketu)\b/,
      'the two points where the Moon’s path crosses the Sun’s. Tradition counts them as planets.',
    ],
    [
      'Sade Sati',
      /\bSade Sati\b/i,
      'about seven and a half years in which Saturn passes your Moon’s sign and the two beside it.',
    ],
  ];
  var PRESSED = 'graha-gati:first-question'; // set by the press, for the page that opens next, and gone once it is asked
  var tab = window.sessionStorage;
  var CHARTS = 'graha-gati:v2'; // what the large interface keeps, in this tab (demo.js)

  function kept() {
    try {
      return JSON.parse(tab.getItem(CHARTS) || '{}') || {};
    } catch {
      return {};
    }
  }
  // "Back" from the answer leads to where the question was pressed: the first view, not the half opened last
  if (history.state && history.state.firstView) {
    var before = kept();
    delete before.mode;
    tab.setItem(CHARTS, JSON.stringify(before));
    history.replaceState(null, '');
  }

  function make(tag, className, parts) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    [].concat(parts || []).forEach(function (part) {
      node.append(part);
    });
    return node;
  }
  function link(href, text, className) {
    var a = make('a', className, text);
    a.href = href;
    return a;
  }

  /** beside the wheel: what this is, what is special about it, and what to press. The words stand in the page itself (index.html), so that they
   *  are there before the large interface's scripts */
  function message() {
    var stage = document.getElementById('landStage');
    var box = document.getElementById('firstView');
    if (!stage || !box) return;
    if (stage.firstElementChild !== box) stage.prepend(box); // read and reached before the sky's own buttons
    if (box.dataset.ready) return;
    box.dataset.ready = '1';
    // only a press on this page asks. An address that did would let any link, or a robot that opens it, spend money
    box.querySelector('.fv-ask').addEventListener('click', function (event) {
      if (event.metaKey || event.ctrlKey || event.shiftKey) return; // a new tab doesn't share what this one keeps
      tab.setItem(PRESSED, '1');
      history.replaceState({ firstView: true }, '');
    });
    // not on every resize of the window: a phone's window also grows when its address bar slides away
    if (window.ResizeObserver) new ResizeObserver(fit).observe(box);
  }

  /** the sky fills the window and stays while the page scrolls. Words that don't fit in it (a small phone, large
   *  letters) would be cut off, so there the sky grows with them and scrolls like any other part of the page */
  function fit() {
    var land = document.getElementById('land');
    var words = document.getElementById('firstView').offsetHeight;
    if (!words) return; // another view is open
    var bar = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--bnav-h')) || 0;
    var head = document.getElementById('landPin').getBoundingClientRect().top + window.scrollY;
    land.style.setProperty('--fv-h', words + 'px');
    land.classList.toggle('fv-tall', words + (window.innerWidth < 1000 ? 72 : 40) > window.innerHeight - bar - head);
  }

  /** the question that was pressed, as soon as the example's box can take it. Once: a reload doesn't ask again */
  function askIt() {
    var send = document.getElementById('kAskSend');
    if (!send || send.disabled || !tab.getItem(PRESSED)) return;
    tab.removeItem(PRESSED);
    var pill = make('button', '', QUESTION);
    pill.type = 'button';
    pill.hidden = true;
    pill.dataset.askSeed = QUESTION; // the box's own way to be asked something
    document.querySelector('#kAsk .k-seeds').append(pill);
    pill.click();
    var log = document.getElementById('kAskLog');
    log.tabIndex = -1;
    log.focus({ preventScroll: true }); // a keyboard goes on from the answer, not from the top of the page
  }

  /** a question goes to the top of the window, for the answer to have the room below it: on a phone the buttons stand under
   *  the answers, and these have no box of their own to scroll in (demo.css). After the page's own scrolling, when it opens at
   *  this section */
  function show() {
    setTimeout(function () {
      var log = document.getElementById('kAskLog');
      if (!log) return; // another section was opened meanwhile
      var newest = [].slice.call(log.querySelectorAll('.k-msg.u')).pop();
      var at = newest && log.scrollHeight <= log.clientHeight + 1 ? newest : log;
      window.scrollTo({
        top: at.getBoundingClientRect().top + window.scrollY - document.getElementById('top').offsetHeight - 12,
        behavior: document.body.classList.contains('rm') ? 'instant' : 'smooth',
      });
    }, 300);
  }
  var questions = 0;
  function asked() {
    var log = document.getElementById('kAskLog');
    var now = log ? log.querySelectorAll('.k-msg.u').length : 0;
    var full = log && log.scrollHeight <= log.clientHeight + 1;
    if (now > questions && full) show(); // one that was typed: a ready one is shown by its own button
    questions = now;
  }

  /** what ask.js puts around an answer, taken apart: "Looked up: ..." before it, then the sources, the facts it rests on, "How this was made: 8 of 10
   *  positions checked by the engine · 1 request to Claude · ..." and what an AI's answer is. Only the last lines count, not words in the answer */
  function parts(answer) {
    var rows = [].slice.call(answer.children);
    var last = rows[rows.length - 1];
    if (!last || !/^AI-generated/.test(last.textContent)) return null; // still being written, or a fixed reply: that stays as it is
    var out = { is: rows.pop() };
    if (rows.length && /^How this was made: /.test(rows[rows.length - 1].textContent)) out.made = rows.pop();
    if (rows.length && /^The facts it rests on\S/.test(rows[rows.length - 1].textContent)) out.facts = rows.pop();
    if (rows.length && /^Sources: /.test(rows[rows.length - 1].textContent)) out.sources = rows.pop();
    if (rows.length > 1 && /^Looked up: /.test(rows[0].textContent)) out.looked = rows.shift();
    out.said = rows;
    return out;
  }
  var CHECKED =
    /^How this was made: (?:(\d+) of (\d+) positions? checked by the engine|no position in it for the engine to check)(.*?) · (\d+ requests? to Claude · .*)$/;
  /** the details under an answer: what was checked, what was not, and what it took */
  function details(p) {
    var made = CHECKED.exec((p.made ? p.made.textContent : '').replace(/\s+/g, ' ').trim());
    var checked = made && made[1] ? [Number(made[1]), Number(made[2])] : null;
    var list = make('ul', 'an-list');
    var row = function (name, words) {
      list.append(make('li', '', [make('b', '', name + ' '), words]));
    };
    if (checked) {
      var left = checked[1] - checked[0];
      // "0 of 4", and below it "not checked: the other 4": two lines that contradict each other
      if (checked[0])
        row(
          'Checked:',
          checked[0] +
            ' of ' +
            checked[1] +
            ' places where the answer says where a planet stands or how it moves. An astronomy engine agrees with them.',
        );
      row(
        'Not checked:',
        (left
          ? (checked[0] === 0
              ? left === 1
                ? 'the one place of a planet in it, which'
                : 'the ' + left + ' places of planets in it, which'
              : left === 1
                ? 'the other one, which'
                : 'the other ' + left + ', which') + ' the check could not read, and '
          : '') + 'what any of it means for you. That is tradition and interpretation.',
      );
    } else if (made) row('Checked:', 'nothing. The answer names no place of a planet that could be compared.');
    if (made && /put its first version right/.test(made[3]))
      row('Put right:', 'something in Claude’s first version was wrong. You see the second.');
    var gone = made && /(one sentence|\d+ sentences) it did not confirm left out/.exec(made[3]);
    if (gone) row('Left out:', gone[1] + ' that the engine did not confirm.');
    if (made && /the reply is the engine’s own/.test(made[3]))
      row('First sentence:', 'by the engine, because it could not confirm Claude’s.');
    if (p.looked) row('Looked up:', p.looked.textContent.replace(/^Looked up: /, ''));
    if (made) row('It took:', made[4]);
    var box = make('details', 'an-foot', [
      make('summary', checked ? 'an-seal' : '', [
        make(
          'span',
          '',
          checked
            ? checked[0]
              ? 'Positions checked: ' + checked[0] + ' of ' + checked[1]
              : 'Positions not checked: the check could not read them'
            : 'How this was made',
        ),
        make('span', 'an-do', 'Details'),
      ]),
      list,
    ]);
    if (p.sources) box.append(p.sources);
    p.is.className = 'an-is';
    box.append(p.is, make('p', '', link('/about/', 'How the check works')));
    return box;
  }
  /** what the engine had worked out before Claude wrote, and Claude names under its answer (ADR 0212) */
  function facts(row) {
    var lines = [].slice
      .call(row.childNodes)
      .filter((node) => node.nodeType === 3 && node.textContent.trim())
      .map((node) => make('li', '', node.textContent.trim()));
    var box = make('details', 'an-facts', [
      make('summary', '', make('span', '', 'The facts it rests on: ' + lines.length)),
      make('ul', 'an-list', lines),
      make(
        'p',
        '',
        'The engine computed these before Claude wrote a word, and Claude named them itself. Whether its words follow from them, only a reader can say.',
      ),
    ]);
    return box;
  }
  /** and what its words mean, when it can't do without them */
  function glossary(said) {
    var text = said.map((p) => p.textContent).join(' ');
    var met = WORDS.filter((w) => w[1].test(text));
    if (!met.length) return null;
    return make('details', 'an-words', [
      make('summary', '', make('span', '', 'What the words mean')),
      make(
        'dl',
        '',
        met.map((w) => make('div', '', [make('dt', '', w[0]), make('dd', '', w[2])])),
      ),
    ]);
  }
  /** the answer is the biggest thing in its card; how it was made is folded away under it, and one line says that it was checked */
  function cards() {
    var log = document.getElementById('kAskLog');
    if (!log) return;
    log.querySelectorAll('.k-msg:not(.u) .bd').forEach(function (answer) {
      if (answer.querySelector('.an-foot')) return;
      var p = parts(answer);
      if (!p || !p.said.length) return;
      [p.looked, p.sources, p.facts, p.made, p.is].forEach((row) => row && row.remove());
      var foot = details(p);
      var words = glossary(p.said);
      answer.append(foot);
      if (p.facts) answer.append(facts(p.facts));
      if (words) answer.append(words);
      if (answer !== [].slice.call(log.querySelectorAll('.k-msg .bd')).pop()) return;
      // a screen reader hears the answer and that it was checked, and not all that is folded away
      var says = document.getElementById('kSays');
      if (says)
        says.textContent =
          p.said.map((row) => row.textContent).join(' ') + ' ' + foot.querySelector('summary span').textContent;
      // whoever pressed a button goes on from the answer; whoever typed is back in the box, to ask the next thing
      if (document.activeElement === document.body || document.activeElement === log) {
        answer.tabIndex = -1;
        answer.focus({ preventScroll: true });
      }
    });
  }

  /** under the made-up chart: the way to one's own */
  function toOwn() {
    var seeds = document.querySelector('#kAsk .k-seeds');
    if (!seeds || seeds.querySelector('.fv-own')) return;
    var now = kept();
    var chart = (now.natals || [])[now.natalIdx || 0] || {};
    var same = ['y', 'm', 'd', 'h', 'mi', 'tz', 'lat', 'lon'].every(function (key) {
      return chart[key] === window.GG_EXAMPLE[key];
    });
    if (!same) return;
    seeds.append(
      make('p', 'fv-own', ['This is a made-up person’s chart. ', link('/?birth=1', 'Use your own birth details')]),
    );
  }

  function draw() {
    message();
    toOwn();
    cards();
    askIt();
    asked();
  }
  function start() {
    new MutationObserver(draw).observe(document.body, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ['disabled'],
    });
    document.addEventListener('click', function (event) {
      if (event.target.closest('#kAsk [data-ask-seed]')) show();
    });
    draw();
  }
  if (document.readyState === 'loading') {
    // the words can be read and pressed while the large scripts are still on their way
    var early = new MutationObserver(function () {
      if (!document.getElementById('landWheel')) return;
      early.disconnect();
      message();
      fit();
    });
    early.observe(document, { childList: true, subtree: true });
    document.addEventListener('DOMContentLoaded', start);
  } else start();
})();
