// The page's first script. Whoever asks for the journey through the sky (/?sky=1) gets it first, and the page stays dark (the lp-boot class) until
// it is up. It stood over the first view for everybody, and no check of ours saw it, because it hid from automated browsers (ADR 0153).
try {
  if (new URLSearchParams(location.search).has('sky')) document.documentElement.classList.add('lp-boot');
} catch {
  // location cannot be read (a sandboxed frame): the page opens as usual
}
