// The year ahead (ADR 0134): a panel under Ask that shows what Claude looks up, live, and then what it wrote. The
// server says what happens as server-sent events; every word of the reading has been checked before it arrives. Everything
// that comes from the server is put in as text, never as markup.
(function () {
  'use strict';
  var ADDRESS = '/api/v1/ai/year-ahead-public';
  var COLOURS = { Sun: 'su', Moon: 'mo', Mars: 'ma', Mercury: 'me', Jupiter: 'ju', Venus: 've', Saturn: 'sa' };
  var panel, chartNow, running;

  function el(tag, className, text) {
    var e = document.createElement(tag);
    if (className) e.className = className;
    if (text != null) e.textContent = text;
    for (var i = 3; i < arguments.length; i++) if (arguments[i]) e.append(arguments[i]);
    return e;
  }
  function context() {
    return typeof window.__ggAskContext === 'function' ? window.__ggAskContext('positions') : null;
  }
  function day(iso, how) {
    return new Date(iso + 'T12:00:00Z').toLocaleDateString('en-GB', Object.assign({ timeZone: 'UTC' }, how));
  }

  // ---------- at work ----------
  var STAGES = [
    'The engine computes your year',
    'Claude reads it and looks things up',
    'The engine checks the positions',
    'Your reading',
  ];
  function board() {
    var list = el('ol', 'ya-work');
    var looked = el('ul', 'ya-steps');
    var items = STAGES.map((words) => el('li', '', null, el('b', '', words)));
    items[1].append(looked);
    list.append.apply(list, items);
    var at = function (n) {
      items.forEach((li, i) => (li.dataset.state = i < n ? 'done' : i === n ? 'busy' : ''));
    };
    at(0);
    return {
      node: list,
      hear: function (kind, data) {
        if (kind === 'events') at(1);
        else if (kind === 'step') looked.append(el('li', '', data.text));
        else if (kind === 'checking') at(2);
        else if (kind === 'correcting')
          items[2].append(el('p', '', 'Something was not right yet. Claude is writing it again.'));
        else if (kind === 'reading') at(4);
      },
    };
  }

  // ---------- the year, as the engine computed it ----------
  function year(events) {
    var from = new Date(events[0].day + 'T00:00:00Z');
    from.setUTCDate(1);
    var span = 13 * 30.44 * 864e5;
    var line = el('ol', 'ya-line');
    var months = el('div', 'ya-months');
    for (var m = 0; m < 13; m++) {
      var first = new Date(Date.UTC(from.getUTCFullYear(), from.getUTCMonth() + m, 1));
      var label = el('span', '', first.toLocaleDateString('en-GB', { month: 'short', timeZone: 'UTC' }));
      label.style.left = ((first - from) / span) * 100 + '%';
      months.append(label);
    }
    var says = el('p', 'ya-says', 'Each dot is something in the sky this year. Choose one to read it.');
    // dots that would touch go on lines of their own: a finger needs the room
    var room = 28 / Math.max(280, (panel.clientWidth || 340) - 76);
    var ends = [];
    events.forEach(function (e) {
      var dot = el('button', 'ya-dot ya-' + e.kind);
      dot.type = 'button';
      dot.setAttribute('aria-label', e.text);
      dot.style.setProperty('--c', 'var(--c-' + (COLOURS[e.graha] || 'ra') + ')');
      var show = function () {
        says.textContent = e.text;
        line.querySelectorAll('[aria-current]').forEach((x) => x.removeAttribute('aria-current'));
        dot.setAttribute('aria-current', 'true');
      };
      dot.addEventListener('click', show);
      dot.addEventListener('mouseenter', show);
      dot.addEventListener('focus', show);
      var at = el('li', '', null, dot);
      var x = (new Date(e.day + 'T00:00:00Z') - from) / span;
      var row = ends.findIndex((end) => x - end >= room);
      if (row < 0) row = ends.length;
      ends[row] = x;
      at.style.left = x * 100 + '%';
      at.style.top = row * 28 + 'px';
      line.append(at);
    });
    line.style.height = ends.length * 28 + 'px';
    return el('div', 'ya-year', null, el('h3', '', 'Your year in the sky'), line, months, says);
  }

  // ---------- the reading ----------
  function paragraphs(text, sources) {
    var box = document.createDocumentFragment();
    text
      .replace(/ ?\[c:([0-9a-f]{6,24})\]/g, function (_, id) {
        var n = sources.findIndex((s) => s.id === id);
        return n < 0 ? '' : ' [' + (n + 1) + ']';
      })
      .replace(/\*\*?/g, '')
      .split(/\n\s*\n/)
      .forEach((p) => p.trim() && box.append(el('p', '', p.trim())));
    return box;
  }
  function reading(r) {
    var box = el('div', 'ya-reading');
    if (r.headline) box.append(el('h3', 'ya-headline', r.headline), el('p', 'ya-opening', r.opening));
    var parts = el('div', 'ya-parts');
    r.parts.forEach(function (p) {
      var part = el('section', '', null, el('h4', '', p.title), paragraphs(p.text, p.sources));
      if (p.sources.length)
        part.append(
          el(
            'p',
            'ya-from',
            p.sources
              .map(
                (s, i) =>
                  '[' +
                  (i + 1) +
                  '] ' +
                  [/glossary/i.test(s.title) ? 'This app’s own glossary' : s.title, s.chapter]
                    .filter((x, n, all) => x && !(n && all[0].toLowerCase().includes(x.toLowerCase())))
                    .join(', '),
              )
              .join(' · '),
          ),
        );
      parts.append(part);
    });
    box.append(parts);
    if (r.left_out.length)
      box.append(
        el(
          'p',
          'ya-from',
          'Left out, because it did not pass the engine’s check: ' + r.left_out.join(', ').toLowerCase() + '.',
        ),
      );
    if (r.moments.length) {
      var list = el('ul', 'ya-moments');
      r.moments.forEach(function (m) {
        list.append(
          el(
            'li',
            '',
            null,
            el('time', '', day(m.day, { day: 'numeric', month: 'long' })),
            el('p', '', m.note.charAt(0).toUpperCase() + m.note.slice(1)),
            el('small', '', m.text),
          ),
        );
      });
      box.append(el('h4', '', 'Dates worth keeping (UTC days)'), list);
    }
    return box;
  }

  /** how it was made, for the fold under it: numbers, and what an AI's answer is */
  function made(r) {
    var box = document.createDocumentFragment();
    var c = r.receipt;
    if (c)
      box.append(
        el(
          'p',
          'ya-from',
          'It took ' +
            [
              c.requests + ' requests to Claude',
              (c.input_tokens + c.output_tokens).toLocaleString('en-US') +
                ' tokens' +
                (c.cost_usd == null ? '' : ' (about US$' + c.cost_usd.toFixed(4) + ')'),
              c.seconds + ' s',
            ].join(' · '),
        ),
      );
    box.append(el('p', 'ya-from', r.disclaimer));
    return box;
  }
  function checked(c) {
    if (c && !c.checked && c.positions) return 'Positions not checked: the check could not read them';
    return c
      ? 'Positions checked: ' +
          c.checked +
          ' of ' +
          c.positions +
          (c.corrected ? ', after a wrong one was put right' : '')
      : 'How this was made';
  }

  // ---------- asking ----------
  function listen(body, hear) {
    var reader = body.getReader();
    var decoder = new TextDecoder();
    var rest = '';
    return (function next() {
      return reader.read().then(function (chunk) {
        rest += decoder.decode(chunk.value || new Uint8Array(), { stream: !chunk.done });
        var events = rest.split('\n\n');
        rest = events.pop();
        events.forEach(function (e) {
          var kind = /^event: (.*)$/m.exec(e);
          var data = /^data: (.*)$/m.exec(e);
          if (kind && data) hear(kind[1], JSON.parse(data[1]));
        });
        return chunk.done ? undefined : next();
      });
    })();
  }
  function start() {
    var chart = context();
    var out = panel.querySelector('.ya-out');
    if (!chart) return out.replaceChildren(el('p', 'ya-says', 'Add a birth first.'));
    var stop = new AbortController();
    var work = board();
    var got = false;
    var sky = null;
    running = stop;
    chartNow = chart;
    buttons();
    out.replaceChildren(work.node);
    out.setAttribute('aria-busy', 'true');
    var over = function (words) {
      got = true;
      out.replaceChildren(el('p', 'ya-says', words));
    };
    fetch(ADDRESS, {
      method: 'POST',
      signal: stop.signal,
      headers: { 'content-type': 'application/json', accept: 'text/event-stream' },
      body: JSON.stringify({ chart: chart }),
    })
      .then(function (r) {
        if (!r.ok || !r.body) throw new Error('status ' + r.status);
        return listen(r.body, function (kind, data) {
          if (kind === 'events' && data.events.length) out.append((sky = year(data.events)));
          work.hear(kind, data);
          if (kind === 'reading') {
            got = true;
            var how = el('details', 'ya-how an-foot', null, null, work.node, made(data));
            how.prepend(
              el(
                'summary',
                data.receipt ? 'an-seal' : '',
                null,
                el('span', '', checked(data.receipt)),
                el('span', 'an-do', 'Details'),
              ),
            );
            out.replaceChildren(reading(data), how); // what was asked for comes first
            var top = out.querySelector('.ya-reading > :first-child');
            if (sky && top) (out.querySelector('.ya-opening') || top).after(sky);
          } else if (kind === 'none') over(data.text);
        });
      })
      .then(function () {
        if (!got) throw new Error('the stream ended early');
      })
      .catch(function () {
        over(stop.signal.aborted ? 'Stopped.' : 'Claude could not be reached. Try again in a minute.');
      })
      .finally(function () {
        if (running === stop) running = null;
        out.removeAttribute('aria-busy');
        buttons();
      });
  }
  function buttons() {
    var b = panel.querySelector('.ya-go');
    b.textContent = running ? 'Stop' : panel.querySelector('.ya-reading') ? 'Write it again' : 'Write my year ahead';
    b.classList.toggle('primary', !running);
  }
  function build() {
    var go = el('button', 'btn primary ya-go', 'Write my year ahead');
    go.type = 'button';
    go.addEventListener('click', () => (running ? running.abort() : start()));
    var head = el(
      'div',
      'panel-head',
      null,
      el('h2', '', 'Your year ahead'),
      el('span', 'eyebrow', 'by Claude, an AI'),
    );
    var what = el(
      'p',
      'panel-desc',
      'Three subjects for the next twelve months, and dates worth keeping. The planets’ positions are checked before you see it. It ' +
        'counts as three questions, and sends the same signs and houses as a question, never your birth details.',
    );
    var out = el('div', 'ya-out');
    out.setAttribute('aria-live', 'polite');
    var box = el('div', 'panel span2', null, head, what, el('div', 'ya-bar', null, go), out);
    box.id = 'yaYear';
    return box;
  }
  /** The app draws its sections again and again: the panel is kept, and put back under Ask each time. */
  function place() {
    var ask = document.getElementById('kAsk');
    if (!ask || (panel && panel.isConnected)) return;
    if (!panel) panel = build();
    var chart = context();
    if (chartNow && chart && chart !== chartNow && !running) {
      panel.querySelector('.ya-out').replaceChildren(); // another chart: the old reading is not about it
      chartNow = null;
      buttons();
    }
    ask.after(panel);
  }
  document.addEventListener('DOMContentLoaded', function () {
    new MutationObserver(place).observe(document.body, { childList: true, subtree: true });
    place();
  });
})();
