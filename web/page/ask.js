// Between the chart's Ask box and this site's service. The box asks `window.claude.use('sample')` for a language model, as a page inside claude.ai
// would. Here it gets one that sends each question to /api/v1/ai/ask-public with the page's own summary of the chart, exactly the text the
// box shows under "What is sent". The birth itself never leaves the browser.
(function () {
  'use strict';
  var KEY = 'graha-gati:v2';

  function fail(code, text) {
    var e = new Error(code);
    e.code = code;
    e.text = text || '';
    return e;
  }
  function saved() {
    try {
      return JSON.parse(localStorage.getItem(KEY) || 'null') || {};
    } catch {
      return {};
    }
  }
  /** each answer as the server sent it, by the text shown for it: the next question returns it with its seal (ADR 0133) */
  var sealed = {};
  /** the question that goes back with every later one until Clear is pressed: somebody may be in danger. Only the last ten turns are sent, so a wish to
   *  die fell out of the talk after five more questions, and the readings began again (ADR 0154). It is the first such question: the service gives the
   *  same reply to each one after it, and the last of those was sent back instead, "Where is Mars?", so after seven the readings began again. It is
   *  kept in this tab, since a reload ended it too (ADR 0158) */
  var HELD = 'graha-gati:held';
  function held() {
    try {
      return sessionStorage.getItem(HELD) || '';
    } catch {
      return '';
    }
  }
  function hold(question) {
    try {
      if (question) sessionStorage.setItem(HELD, question);
      else sessionStorage.removeItem(HELD);
    } catch {
      /* a browser that keeps nothing: then it lasts as long as the last ten turns */
    }
  }
  // before the box draws itself anew
  document.addEventListener(
    'click',
    function (event) {
      if (event.target.closest && event.target.closest('#kAskClear')) hold('');
    },
    true,
  );

  /** the call as the box makes it: (messages, { signal, onText }) -> { text } */
  function sample(input, opts) {
    var o = opts || {};
    var turns = (input || []).slice(1); // the first message has rules and a chart: the server makes its own
    var last = turns[turns.length - 1];
    if (!last || last.role !== 'user') return Promise.reject(fail('error'));
    if (last.content.length > 1000) return Promise.reject(fail('prompt_too_large'));
    var before = turns.slice(0, -1);
    var recent = before.slice(-10);
    var wish = held();
    var there = recent.some(function (t) {
      return t.role === 'user' && t.content === wish;
    });
    if (wish && !there) recent = [{ role: 'user', content: wish }].concat(recent.slice(-9));
    var history = recent.map(function (t) {
      if (t.role === 'assistant' && sealed[t.content]) return sealed[t.content];
      return { role: t.role, content: (t.role === 'assistant' ? bare(t.content) : String(t.content)).slice(0, 6000) };
    });
    var S = saved();
    return asked(S, last.content, history, o);
  }

  // what this page adds around an answer: Claude is not sent it back as if it had said it
  var LOOKED = '*Looked up: ';
  var SOURCES = '\n\n**Sources: ';
  var FACTS = '\n\n**The facts it rests on**';
  var MADE = '\n\n*How this was made: ';
  // under whom to call, in every such reply: nobody could know that the box stays like this until it is cleared (ADR 0158)
  var GO_ON = '\n\nWhen you want to go on, press Clear.';
  function bare(text) {
    var said = String(text);
    if (said.indexOf(LOOKED) === 0) said = said.slice(said.indexOf('\n\n') + 2);
    [SOURCES, FACTS, MADE, GO_ON].forEach(function (mark) {
      if (said.indexOf(mark) > 0) said = said.slice(0, said.indexOf(mark));
    });
    return said;
  }

  /** the engine's own lines that Claude named under its answer (ADR 0212), one below the other */
  function facts(a) {
    var lines = (a.facts || []).map(function (f) {
      return '\n' + f.says;
    });
    return lines.length ? FACTS + lines.join('') : '';
  }
  /** how the answer was made (ADR 0130), in one line: how many of its positions the engine checked (ADR 0139), and what it took */
  function made(r) {
    if (!r) return '';
    var line = r.positions
      ? r.checked + ' of ' + r.positions + (r.positions === 1 ? ' position' : ' positions') + ' checked by the engine'
      : 'no position in it for the engine to check';
    if (r.left_out)
      line += ' · ' + (r.left_out === 1 ? 'one sentence' : r.left_out + ' sentences') + ' it did not confirm left out';
    else if (r.corrected) line += ', after Claude put its first version right';
    if (r.by_engine) line += ' · the reply is the engine’s own';
    line += ' · ' + r.requests + (r.requests === 1 ? ' request' : ' requests') + ' to Claude';
    line += ' · ' + (r.input_tokens + r.output_tokens).toLocaleString('en-US') + ' tokens';
    if (r.cost_usd != null) line += ' (about US$' + r.cost_usd.toFixed(4) + ')';
    return MADE + line + ' · ' + r.seconds + ' s*';
  }

  /** the answer, from a service that says what it does meanwhile (server-sent events, ADR 0130) */
  function heard(body, onText) {
    var reader = body.getReader();
    var decoder = new TextDecoder();
    var rest = '';
    var steps = [];
    function show(now) {
      if (onText)
        onText({
          text: steps
            .map((s) => '*Looked up: ' + s + '*')
            .concat('*' + now + '*')
            .join('\n'),
        });
    }
    function read(event) {
      var kind = /^event: (.*)$/m.exec(event);
      var data = /^data: (.*)$/m.exec(event);
      if (!kind || !data) return null; // a comment that only keeps the connection open
      var said = JSON.parse(data[1]);
      if (kind[1] === 'answer') return said;
      if (kind[1] === 'failed') throw fail('error');
      if (kind[1] === 'step') {
        steps.push(said.text);
        show('Thinking…');
      } else if (kind[1] === 'checking') show('Checking the answer against the engine…');
      else if (kind[1] === 'correcting') show('Something was not right yet. Claude is writing it again…');
      return null;
    }
    return (function next() {
      return reader.read().then(function (chunk) {
        rest += decoder.decode(chunk.value || new Uint8Array(), { stream: !chunk.done });
        var events = rest.split('\n\n');
        rest = events.pop();
        for (var i = 0; i < events.length; i++) {
          var answer = read(events[i]);
          if (answer) return answer;
        }
        if (chunk.done) throw fail('error');
        return next();
      });
    })();
  }

  /** the answer with each citation mark ([c:<id>]) as the number of its classical source, listed below it */
  function withSources(a) {
    var sources = a.sources || [];
    var steps = a.steps || [];
    var looked = steps.length ? LOOKED + steps.join(' · ') + '*\n\n' : '';
    var text =
      looked +
      a.answer.replace(/ ?\[c:([0-9a-f]{6,24})\]/g, function (_, id) {
        for (var i = 0; i < sources.length; i++) if (sources[i].id === id) return ' [' + (i + 1) + ']';
        return '';
      });
    if (!sources.length) return text;
    // the app's own list of terms is no classical text, and is not called one (ADR 0139)
    var own = sources.filter(function (s) {
      return /glossary/i.test(s.title);
    }).length;
    var from = own === sources.length ? 'this app’s own glossary' : 'the classical texts';
    if (own && own < sources.length) from += ' and this app’s own glossary';
    var list = sources.map(function (s, i) {
      // a chapter the title already names, or a verse that is only the entry's own key, says nothing more
      var chapter = s.chapter && s.title.toLowerCase().indexOf(s.chapter.toLowerCase()) < 0 ? s.chapter : '';
      var verse = /\d/.test(s.verse || '') ? s.verse : '';
      var title = /glossary/i.test(s.title) ? 'This app’s own glossary' : s.title;
      return '[' + (i + 1) + '] ' + [title, chapter, s.heading, verse].filter(Boolean).join(', ');
    });
    return text + SOURCES + from + '**\n' + list.join('\n');
  }

  /** the question with the chart's summary, never the birth */
  function asked(S, question, history, o) {
    // signs and houses, and nothing else: the service takes no other summary (positions.py)
    var chart = typeof window.__ggAskContext === 'function' ? window.__ggAskContext('positions') : null;
    if (!chart) return Promise.reject(fail('not_granted', 'Add a birth first.'));
    return fetch('/api/v1/ai/ask-public', {
      method: 'POST',
      signal: o.signal,
      headers: { 'content-type': 'application/json', accept: 'text/event-stream, application/json' },
      body: JSON.stringify({ question: question, chart: chart, history: history }),
    })
      .then(function (r) {
        if (r.status === 429) throw fail('rate_limited');
        if (r.status === 413) throw fail('prompt_too_large');
        if (!r.ok) {
          return r.json().then(
            function (p) {
              throw fail('error', p && p.detail);
            },
            function () {
              throw fail('error');
            },
          );
        }
        var kind = r.headers.get('content-type') || '';
        return kind.indexOf('text/event-stream') === 0 ? heard(r.body, o.onText) : r.json();
      })
      .then(function (a) {
        if (a.keep_question && !held()) hold(question);
        // a model's answer is labelled as AI-generated; the chart's own facts (a limit reached) are not
        var text =
          withSources(a) +
          (a.outcome === 'answered' ? facts(a) + made(a.receipt) : '') +
          (a.keep_question ? GO_ON : '');
        if (a.ai_generated) text += '\n\n*' + a.disclaimer + '*';
        // whole or not at all: a shortened answer would no longer match its seal
        if (a.seal && a.answer.length <= 6000) sealed[text] = { role: 'assistant', content: a.answer, seal: a.seal };
        if (o.onText) o.onText({ text: text });
        return { text: text, truncated: !!a.truncated };
      })
      .catch(function (e) {
        if (e && e.name === 'AbortError') throw fail('cancelled');
        throw e;
      });
  }

  window.claude = Object.freeze({
    use: function (name) {
      return Promise.resolve(name === 'sample' ? sample : null);
    },
  });
})();
