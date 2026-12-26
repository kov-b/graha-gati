// The page asks Google Fonts for the Indian scripts' fonts when somebody chooses another language than English. This site asks nothing of any
// other site, so that one address is pointed at the same fonts served from here (build.mjs). Every other <link> is left alone.
(function () {
  'use strict';
  var GOOGLE_FONTS = 'https://fonts.googleapis.com/css2?';
  var LOCAL = '/fonts/scripts/scripts.css';
  var href = Object.getOwnPropertyDescriptor(HTMLLinkElement.prototype, 'href');
  if (!href || !href.set || !href.get) return;
  var set = href.set;
  Object.defineProperty(HTMLLinkElement.prototype, 'href', {
    configurable: true,
    enumerable: href.enumerable,
    get: href.get,
    set: function (value) {
      set.call(this, typeof value === 'string' && value.indexOf(GOOGLE_FONTS) === 0 ? LOCAL : value);
    },
  });
})();
