// When a planet's combustion (moudhyam) begins or ends.
import { combustion } from './dignity';
import { GG, graha } from './gg';
import { findIdxChange } from './search';

/** the next (dir +1) or previous (dir −1) change of combustion: {jd, from, to}, to = 1 when the planet becomes combust */
export function combustChange(gid: string, jd0: number, dir: number, limitJd: number, trueNode?: boolean) {
  const g = graha(gid);
  const sun = graha('Sun');
  const f = (jd: number) => {
    const r = GG.lonSpeed(g, jd, trueNode);
    const c = combustion(gid, r.lon, GG.lon(sun, jd), r.speed < 0);
    return c && c.combust ? 1 : 0;
  };
  return findIdxChange(f, jd0, dir, gid === 'Mercury' || gid === 'Venus' ? 0.5 : 1, limitJd);
}
