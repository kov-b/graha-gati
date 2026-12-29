// How many of 100 charts have a yoga or a dosha, counted by tests/how-common.test.ts with the page's own rules on 4,000 births (ADR 0180).
// A dosha that nearly everybody has is nothing to be afraid of, and a visitor should be able to see that.
import COUNTED from './how-common.json';
import { NABHASA_EFFECT } from './texts';

export function howCommon(name: string): string {
  // a shape of the whole chart that never came up is rare, not unknown
  const share = (COUNTED.share as Record<string, number>)[name] ?? (name in NABHASA_EFFECT ? 0 : undefined);
  if (share === undefined) return '';
  if (name === 'Sade Sati') return `${Math.round(share)} of 100 people have it at any time.`;
  if (share < 1) return 'Fewer than 1 in 100 charts have it.';
  return `${Math.round(share)} of 100 charts have it by this rule.`;
}
