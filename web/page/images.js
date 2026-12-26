// The page previews a picture that it has drawn in an <img> with a blob: address. So that no rule for pictures has to be
// loosened for it, an image given a blob: address that this page made is shown from the same bytes as a data: address, read in the browser. Downloads still use
// the blob: address: a link is not an image.
(function () {
  'use strict';
  var blobs = new Map(); // blob: URL -> the Blob this page made it from
  var create = URL.createObjectURL;
  var revoke = URL.revokeObjectURL;
  URL.createObjectURL = function (obj) {
    var url = create.call(URL, obj);
    if (obj instanceof Blob) blobs.set(url, obj);
    return url;
  };
  URL.revokeObjectURL = function (url) {
    blobs.delete(url);
    return revoke.call(URL, url);
  };
  var src = Object.getOwnPropertyDescriptor(HTMLImageElement.prototype, 'src');
  if (!src || !src.set || !src.get) return;
  var set = src.set;
  Object.defineProperty(HTMLImageElement.prototype, 'src', {
    configurable: true,
    enumerable: src.enumerable,
    get: src.get,
    set: function (value) {
      var blob = typeof value === 'string' ? blobs.get(value) : undefined;
      if (!blob) {
        set.call(this, value);
        return;
      }
      var reader = new FileReader();
      reader.onload = () => set.call(this, String(reader.result));
      reader.readAsDataURL(blob);
    },
  });
})();
