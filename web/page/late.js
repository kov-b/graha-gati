// What the first view doesn't need comes when the page stands (ADR 0144): the stars after it has loaded, on a phone when somebody
// touches or scrolls it, because drawing them keeps a phone busy for seconds (ADR 0148), and the names of the
// towns, two megabytes of them, when somebody is about to look for one. The large interface waits for each with "gg-data".
(function () {
  'use strict';
  var asked = {};
  function load(name) {
    if (asked[name]) return;
    asked[name] = true;
    var script = document.createElement('script');
    script.src = '/js/' + name + '.js';
    script.onload = function () {
      var field = document.activeElement;
      // whoever was already typing a town gets their search again, now that there are towns
      if (name === 'places' && field && field.matches('input') && field.value)
        field.dispatchEvent(new Event('input', { bubbles: true }));
    };
    script.onerror = function () {
      asked[name] = false; // the next time somebody needs it, it is asked for again
    };
    document.body.append(script);
  }
  function stars() {
    load('sky-textures');
    load('stars');
  }
  var MOVES = ['pointerdown', 'click', 'keydown', 'scroll'];
  function moved(event) {
    // whoever asks sees the answer next, and no sky
    if (event.target.closest && event.target.closest('.fv-ask')) return;
    MOVES.forEach(function (kind) {
      window.removeEventListener(kind, moved, true);
    });
    stars();
  }
  function soon() {
    var first = document.getElementById('firstView');
    var small = window.matchMedia && matchMedia('(max-width: 700px)').matches;
    if (small && !window.scrollY && first && first.getClientRects().length)
      return MOVES.forEach(function (kind) {
        window.addEventListener(kind, moved, { capture: true, passive: true });
      });
    if (window.requestIdleCallback) window.requestIdleCallback(stars, { timeout: 2000 });
    else setTimeout(stars, 200);
  }
  if (document.readyState === 'complete') soon();
  else window.addEventListener('load', soon);
  // the birth form, the location and every other field; and the pointer on its way there
  ['focusin', 'pointerover', 'touchstart'].forEach(function (kind) {
    document.addEventListener(
      kind,
      function (event) {
        var at =
          event.target.closest &&
          event.target.closest('input, textarea, select, #locBtn, [data-open-loc], [data-mode], [data-hk="add-birth"]');
        if (at) load('places');
      },
      { passive: true },
    );
  });
})();
