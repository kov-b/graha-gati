// The page looks up every file it needs in window.GG_ASSETS (js/assets.js). This adds the lists of India's towns and villages, one file for
// each first letter (public/places/README.md), which the search for a birthplace reads when it needs them.
(function () {
  'use strict';
  var extra = {};
  '0abcdefghijklmnopqrstuvwxyz'.split('').forEach(function (c) {
    extra['places/in/' + c + '.txt'] = '/places/in/' + c + '.txt';
  });
  var table;
  Object.defineProperty(window, 'GG_ASSETS', {
    configurable: true,
    enumerable: true,
    get: function () {
      return table;
    },
    set: function (value) {
      table = value && typeof value === 'object' ? Object.assign(value, extra) : value;
    },
  });
})();
