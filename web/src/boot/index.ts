// The page's first script. The launch page comes first, so the page stays dark (the lp-boot class) until it is up; not
// under automation, and not when the page opens on a shared or deep link (#…), which goes straight to what it names.
try {
  if (!navigator.webdriver && !location.hash) document.documentElement.classList.add('lp-boot');
} catch {
  // navigator or location cannot be read (a sandboxed frame): the page opens as usual
}
