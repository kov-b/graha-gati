// @vitest-environment node
// The page's engine (positions, panchanga, dashas, houses, charts) as the build ships it, asked thousands of questions
// in a sandbox with the clock stopped. The answers are hashed per question and compared with engine-recorded.json,
// which was recorded from the page this repository was made from. Run "npm run build" first.
// After a change that is meant: RECORD=1 npm test, and look at which answers changed.
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import vm from 'node:vm';
import { probeAstro, probeAstro2, probeEngine, probeKit } from './engine-probes.mjs';

const SITE = process.env.SITE ?? 'dist';
const SCRIPTS = process.env.SCRIPTS ?? 'js';
const FILE = 'tests/engine-recorded.json';
const LOADED = ['ephemeris', 'eclipses', 'tz-history', 'engine', 'places', 'astro', 'astro2', 'kit'];
const PROBES = { engine: probeEngine, astro: probeAstro, astro2: probeAstro2, kit: probeKit };

/** numbers as text, so that NaN, Infinity and -0 count too */
function text(value: unknown, SandboxSet: typeof Set): string {
  return JSON.stringify(value, (_, x: unknown) => {
    if (typeof x === 'number') return Object.is(x, -0) ? '-0' : String(x);
    if (ArrayBuffer.isView(x)) return Array.from(x as unknown as ArrayLike<number>);
    return x instanceof SandboxSet ? { set: [...x] } : x;
  });
}

async function answers(probe: () => unknown): Promise<Record<string, string>> {
  const sandbox = vm.createContext({ atob, Event: class {}, dispatchEvent: () => true });
  sandbox.window = sandbox;
  sandbox.fetch = (src: string) => {
    const file = join(SITE, src);
    const ok = /^\/?places\/in\/[a-z0-9]\.txt$/.test(src) && existsSync(file);
    return Promise.resolve({ ok, text: () => Promise.resolve(ok ? readFileSync(file, 'utf8') : '') });
  };
  vm.runInContext('Date.now = () => 1790000000000;', sandbox);
  // the engine's own probe looks at it before it has read its tables
  const files = probe === probeEngine ? LOADED.slice(0, 4) : LOADED;
  for (const name of files) vm.runInContext(readFileSync(join(SITE, SCRIPTS, `${name}.js`), 'utf8'), sandbox);
  const given = (await vm.runInContext(`(${probe.toString()})()`, sandbox)) as [string, unknown][];
  const SandboxSet = vm.runInContext('Set', sandbox) as typeof Set;
  return Object.fromEntries(
    given.map(([label, value]) => [
      label,
      createHash('sha256')
        .update(String(text(value, SandboxSet)))
        .digest('hex')
        .slice(0, 12),
    ]),
  );
}

test.each(Object.entries(PROBES))('%s answers as recorded', { timeout: 110_000 }, async (name, probe) => {
  const now = await answers(probe);
  const all = (existsSync(FILE) ? JSON.parse(readFileSync(FILE, 'utf8')) : {}) as Record<string, object>;
  if (process.env.RECORD) writeFileSync(FILE, JSON.stringify({ ...all, [name]: now }, null, 1) + '\n');
  else expect(now).toEqual(all[name]);
});
