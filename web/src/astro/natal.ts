// A birth chart: the nine grahas and the lagna, with their signs and ashtakavarga.
import { ashtakavarga } from './ashtakavarga';
import { GG, GRAHAS } from './gg';
import { ascendant } from './sun';

export function natalChart(birthJd: number, lat: number, lon: number, trueNode?: boolean) {
  type Point = { id: string; lon: number; speed: number; d: ReturnType<typeof GG.describe>; retro?: boolean };
  const pts: Record<string, Point> = {};
  for (const g of GRAHAS) {
    const r = GG.lonSpeed(g, birthJd, trueNode);
    // the nodes' backward motion is their nature, not retrogression
    pts[g.id] = { id: g.id, lon: r.lon, speed: r.speed, d: GG.describe(r.lon), retro: r.speed < 0 && !g.node };
  }
  const asc = ascendant(birthJd, lat, lon);
  pts.Lagna = { id: 'Lagna', lon: asc, speed: 0, d: GG.describe(asc) };
  const signs: Record<string, number> = {};
  for (const k in pts) signs[k] = pts[k]!.d.sign;
  return {
    jd: birthJd,
    lat,
    lon,
    pts,
    signs,
    av: ashtakavarga(signs),
    moonNak: pts.Moon!.d.nak,
    moonSign: pts.Moon!.d.sign,
    lagnaSign: pts.Lagna.d.sign,
  };
}
