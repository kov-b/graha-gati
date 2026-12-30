// Loaded first, before the page's large scripts. It keeps nothing: what the page saves lasts as long as this tab. "/?example=1" opens a made-up chart at Ask.
(function () {
  'use strict';
  var tab = window.sessionStorage;
  try {
    // the large interface saves charts and settings in localStorage: here that is the tab's own, gone when it closes
    Object.defineProperty(window, 'localStorage', { configurable: true, get: () => tab });
  } catch {
    /* a browser that refuses keeps them on the device, never on a server */
  }
  function kept() {
    return JSON.parse(tab.getItem('graha-gati:v2') || '{}') || {};
  }
  // a first visit starts as a beginner's. The large interface would ask "How deep do you want to go?" on five tabs, one after the other, until
  // somebody has chosen; the buttons under the tabs still change it
  if (!tab.getItem('graha-gati:v2')) tab.setItem('graha-gati:v2', JSON.stringify({ level: 1 }));
  // the journey through the sky stands over a chart for whoever scrolls up to it. What it says comes first (ADR 0146)
  tab.setItem('graha-gati:ki-seen', '1');
  // the made-up chart: a birth of nobody's
  var birth = { y: 1990, m: 8, d: 15, h: 6, mi: 30, s: 0, tz: 'Asia/Kolkata', clk: 'zone', lat: 17.385, lon: 78.4867 };
  birth.label = 'A made-up person';
  birth.place = 'Hyderabad';
  window.GG_EXAMPLE = birth;
  if (new URLSearchParams(location.search).has('example')) {
    var now = kept();
    var own = (now.natals || []).filter((n) => n.label !== birth.label);
    var opened = {
      natals: own.concat(birth),
      natalIdx: own.length,
      natal: birth,
      showWelcome: false,
      level: now.level || 1, // the short menu; "Change" beside it opens the rest
      askScope: 'positions',
      guide: { transits: true, kundali: true },
    };
    // what the visitor chose stays: the colours, the place, and above, charts of their own
    ['theme', 'themeMigrated', 'theme46', 'theme48', 'loc'].forEach((key) => {
      if (now[key]) opened[key] = now[key];
    });
    tab.setItem('graha-gati:v2', JSON.stringify(opened));
    history.replaceState(null, '', '/?open=k%3AkAsk'); // the large interface opens at this section (shell.js)
  }
  // who comes to ask doesn't get a tour first, whose window stood over the box
  if (new URLSearchParams(location.search).has('open'))
    tab.setItem(
      'graha-gati:v2',
      JSON.stringify(Object.assign({}, kept(), { guide: { transits: true, kundali: true } })),
    );
  // the site's name leads to the front door, which is the journey through the sky (boot/start.ts), and not to the half that was opened last
  if (new URLSearchParams(location.search).has('home')) {
    tab.removeItem('graha-gati:sky-seen');
    var stay = kept();
    delete stay.mode;
    tab.setItem('graha-gati:v2', JSON.stringify(stay));
    history.replaceState(null, '', '/');
  }
  // "Use your own birth details": the form for a new chart, beside any that are there (ADR 0146)
  var ownBirth = new URLSearchParams(location.search).has('birth');
  if (ownBirth) {
    tab.setItem('graha-gati:v2', JSON.stringify(Object.assign({}, kept(), { mode: 'kundali', showWelcome: false })));
    history.replaceState(null, '', '/');
  }

  // the first view stands in the page (index.html). Whoever comes back to a chart, or by an address that opens one, sees the large interface's own
  // cover until that is drawn (first.css)
  var mode = kept().mode;
  if (!mode && !location.search && !location.hash) document.documentElement.classList.add('first-visit');

  function link(href, text, className) {
    var a = document.createElement('a');
    a.href = href;
    a.textContent = text;
    if (className) a.className = className;
    return a;
  }
  function add() {
    // the header's place for a link: on the full site it leads to the new pages, which the demo does not have
    var old = document.getElementById('newSite');
    if (old) {
      var ask = link('/?example=1', 'Ask', 'btn quiet sm demo-link');
      var claude = document.createElement('span'); // a small phone has room for one word
      claude.className = 'demo-wide';
      claude.textContent = ' Claude';
      ask.append(claude);
      ask.setAttribute('aria-label', 'Ask Claude');
      // somebody who has a chart of their own open asks about that one. It led to the made-up person's every time (ADR 0153)
      ask.addEventListener('click', function (event) {
        // the box is on the screen already: going there again would load the page anew and lose the talk
        var box = document.getElementById('kAsk');
        if (box && box.getClientRects().length && !(event.metaKey || event.ctrlKey || event.shiftKey)) {
          event.preventDefault();
          box.scrollIntoView({ block: 'start' });
          var words = document.getElementById('kAskIn');
          if (words) words.focus({ preventScroll: true });
          return;
        }
        var now = kept();
        if (!now.natal || now.natal.label === birth.label) return;
        ask.href = '/?open=k%3AkAsk';
      });
      old.replaceWith(ask);
    }
    // under Ask's own button, each time the box is drawn: what asking means. The one warning on this screen
    var asking = function () {
      var bar = document.querySelector('#kAsk .k-askbar');
      if (!bar || bar.parentElement.querySelector('.demo-terms')) return;
      var p = document.createElement('p');
      p.className = 'note demo-terms';
      p.append(
        'Claude can be wrong, and a reading is no advice. By asking, you confirm that you are 18 or over and accept the ',
        link('/terms/', 'terms'),
        '. Your question is sent to Anthropic, whose AI answers it (',
        link('/privacy/', 'privacy'),
        '). It answers in English, the language the engine can check.',
      );
      bar.after(p);
      p.after(bar.parentElement.querySelector('.k-seeds')); // the box first, and then the ready questions
    };
    // the location button is called what its words say ("Set location", or the place): a phone hides the words
    var place = function () {
      var words = document.getElementById('locName');
      var button = document.getElementById('locBtn');
      if (words && button && button.getAttribute('aria-label') !== words.textContent)
        button.setAttribute('aria-label', words.textContent);
    };
    // the form for a chart of one's own, when the example or another chart is open already
    var openBirth = function () {
      if (!ownBirth) return;
      var add = document.querySelector('[data-k-add]');
      if (!add && !document.getElementById('natalForm')) return;
      ownBirth = false;
      if (add) add.click();
    };
    // a new chart opens at what it says: its overview, or the box for questions if that is where the visitor came from
    var saved = false;
    document.addEventListener('click', function (event) {
      if (event.target.closest('#n-save')) saved = true;
    });
    var openChart = function () {
      var section =
        saved && !document.getElementById('natalForm') && document.querySelector('[data-ksec][aria-current="true"]');
      if (!section) return;
      saved = false;
      section.click();
    };
    // a beginner is asked for the date, the time, the town and a name. The town brings its coordinates and its clock
    var birthForm = function () {
      var form = document.getElementById('natalForm');
      if (!form || form.querySelector('.demo-more')) return;
      var more = document.createElement('button');
      more.type = 'button';
      more.className = 'btn quiet sm demo-more';
      more.textContent = 'Town not in the list? Coordinates and more';
      more.addEventListener('click', function () {
        form.classList.add('all');
        document.getElementById('n-lat').focus();
      });
      var row = document.createElement('div');
      row.className = 'full demo-more-row';
      row.append(more);
      document.getElementById('n-label').closest('.field').after(row);
    };
    // what the numbers rest on is for whoever wants to know: behind one line
    var footer = function () {
      var long = document.querySelector('#foot > .ft-cols');
      if (!long) return;
      var more = document.createElement('details');
      var title = document.createElement('summary');
      title.textContent = 'How the numbers are made, and who made what is shown';
      more.className = 'ft-more';
      long.before(more);
      more.append(title, long);
    };
    var draw = function () {
      asking();
      place();
      openBirth();
      openChart();
      birthForm();
      footer();
    };
    new MutationObserver(draw).observe(document.body, { childList: true, subtree: true });
    draw();
    var foot = document.getElementById('foot');
    if (!foot) return;
    var p = document.createElement('p');
    p.className = 'hint';
    p.append(
      'A personal demo. Traditional interpretation, for study and reflection; not medical, legal or ' +
        'financial advice. This site stores nothing you type. Not affiliated with Anthropic or NASA. ',
      link('/check/', 'What this is, and how to check it'),
      ' · ',
      link('/about/', 'About, and how it uses Claude'),
      ' · ',
      link('/terms/', 'Terms'),
      ' · ',
      link('/privacy/', 'Privacy'),
      ' · ',
      link('/credits/', 'Credits and licences'),
    );
    foot.insertBefore(p, foot.firstChild);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', add);
  else add();
})();
