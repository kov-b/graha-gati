// The page's first script. Whoever gets the journey through the sky first sees its name on a dark page (the lp-boot class) until it is up, and
// not the page beneath it for a moment.
import { SEEN, startsWithTheSky } from './start';

const page = document.documentElement;
try {
  if (startsWithTheSky(location, sessionStorage, matchMedia('(prefers-reduced-motion: reduce)').matches)) {
    page.classList.add('lp-boot');
    // a slow line, or a script that fails: then the question, and no dark page for ever
    setTimeout(() => page.classList.remove('lp-boot'), 9000);
  }
  sessionStorage.setItem(SEEN, '1');
} catch {
  // the address or the tab's memory cannot be read (a sandboxed frame): the page opens as usual
}
