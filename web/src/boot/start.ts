// What a visitor sees first (ADR 0164).

/** set once this tab has opened any of our pages */
export const SEEN = 'graha-gati:sky-seen';

/** The journey through the sky opens the front door, once in a tab, and ends at the question to Claude. Not on an address that names something
 *  else, and not for whoever asked their device for less motion: they get the question at once. */
export function startsWithTheSky(
  at: Pick<Location, 'pathname' | 'search' | 'hash'>,
  tab: Pick<Storage, 'getItem'>,
  still: boolean,
): boolean {
  if (new URLSearchParams(at.search).has('sky')) return true;
  return at.pathname === '/' && !at.search && !at.hash && !still && !tab.getItem(SEEN);
}
