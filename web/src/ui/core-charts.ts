// The interface's chart renderers: South, North and East Indian charts over a point list (core-tables' cells). Each chart numbers its planets in the order drawn, for the reveal.
import { AB, HOUSE_WORD, KEY, MON, esc, zglyph } from './core-basics';
import { EN, PL_AB, SOUTH_ORDER, VARGA_NAME, natalHouse, sign3 } from './core-common';
import { A, HR, S } from './core-state';
import { buildCells, natalPoints, type Cell, type ChartInput } from './core-tables';
import { PN, T, rashiPrimary, tr } from './core-words';

/** what a chart writes in its centre (South, East) or on its top diamond (North) */
export interface ChartCentre {
  title: string;
  sub: string;
  small?: string;
  northLabel?: string;
}

// stagger index for the chart reveal
let chartPi = 0;
export function southChart(cells: Cell[][], asc: number | null | undefined, _D: number, centre: ChartCentre): string {
  chartPi = 0;
  let cj = 0;
  const pl = (x: Cell) =>
    `<span class="p ${x.tr ? 'tr' : 'nt'}" data-pid="${x.tr ? '' : x.id}" style="--c:var(--c-${KEY[x.id]});--i:${chartPi++}" title="${x.id}${x.deg == null ? '' : ` ${x.deg}°`}${x.retro ? ' retrograde' : ''}">${PL_AB[x.id]}${x.deg == null ? '' : `<small>${x.deg}°</small>`}${x.retro ? '<i>R</i>' : ''}</span>`;
  let h = '<div class="south" role="img" aria-label="South Indian chart">',
    centreDone = false;
  for (const sg of SOUTH_ORDER) {
    if (sg < 0) {
      if (!centreDone) {
        centreDone = true;
        h += `<div class="sc-centre">${asc != null ? HR.rashiArt(asc, 'sc-art', false) : ''}<b>${centre.title}</b><span>${centre.sub}</span><small>${centre.small}</small></div>`;
      }
      continue;
    }
    const c = cells[sg]!,
      house = asc == null ? null : natalHouse(sg, asc);
    h += `<div class="sc ${sg === asc ? 'asc' : ''} ${c.some((x) => !x.tr) ? 'has' : ''}" data-sign="${sg}" style="--j:${cj++}"><div class="sn"><span class="zg">${zglyph(sg)}${sign3(sg)}</span>${house ? `<span class="hno num" title="house ${house}">${house}</span>` : ''}</div><div class="pl">${c
      .filter((x) => !x.tr)
      .map(pl)
      .join('')}${c
      .filter((x) => x.tr)
      .map(pl)
      .join('')}</div></div>`;
  }
  return h + '</div>';
}
export const svgPlanet = (x: number, y: number, pl: Cell): string =>
  `<text class="pl ${pl.tr ? 'tr' : 'nt'}" data-pid="${pl.tr ? '' : pl.id}" x="${x.toFixed(1)}" y="${y.toFixed(1)}" text-anchor="middle" style="--c:var(--c-${KEY[pl.id]});--i:${chartPi++}"><tspan class="ab">${PL_AB[pl.id]}</tspan>${pl.deg == null ? '' : `<tspan class="dg" dx="1">${pl.deg}°</tspan>`}${pl.retro ? '<tspan class="rt" dx="1">R</tspan>' : ''}</text>`;
/** a house's planets in rows of `perRow`, centred on (cx, cy) */
export function svgPlanets(cx: number, cy: number, list: readonly Cell[], perRow: number, rowH: number): string {
  const rows = [];
  for (let i = 0; i < list.length; i += perRow) rows.push(list.slice(i, i + perRow));
  const y0 = cy - ((rows.length - 1) * rowH) / 2;
  return rows
    .map((row, r) => row.map((pl, i) => svgPlanet(cx + (i - (row.length - 1) / 2) * 42, y0 + r * rowH, pl)).join(''))
    .join('');
}
type Pt = [number, number];
// North Indian: houses fixed, the ascendant (or the reference sign) in the top diamond; sign numbers written in
export function northChart(cells: Cell[][], asc: number, _D: number, centre: ChartCentre): string {
  const W = 400,
    poly: Record<number, Pt[]> = {
      1: [
        [200, 0],
        [100, 100],
        [200, 200],
        [300, 100],
      ],
      2: [
        [0, 0],
        [200, 0],
        [100, 100],
      ],
      3: [
        [0, 0],
        [100, 100],
        [0, 200],
      ],
      4: [
        [0, 200],
        [100, 100],
        [200, 200],
        [100, 300],
      ],
      5: [
        [0, 200],
        [100, 300],
        [0, 400],
      ],
      6: [
        [0, 400],
        [100, 300],
        [200, 400],
      ],
      7: [
        [200, 400],
        [100, 300],
        [200, 200],
        [300, 300],
      ],
      8: [
        [200, 400],
        [300, 300],
        [400, 400],
      ],
      9: [
        [400, 400],
        [300, 300],
        [400, 200],
      ],
      10: [
        [400, 200],
        [300, 300],
        [200, 200],
        [300, 100],
      ],
      11: [
        [400, 200],
        [300, 100],
        [400, 0],
      ],
      12: [
        [400, 0],
        [300, 100],
        [200, 0],
      ],
    };
  const centroid: Record<number, Pt> = {
    1: [200, 100],
    2: [100, 38],
    3: [36, 100],
    4: [100, 200],
    5: [36, 300],
    6: [100, 366],
    7: [200, 300],
    8: [300, 366],
    9: [364, 300],
    10: [300, 200],
    11: [364, 100],
    12: [300, 38],
  };
  const numPos: Record<number, Pt> = {
    1: [200, 162],
    2: [100, 84],
    3: [84, 100],
    4: [162, 200],
    5: [84, 300],
    6: [100, 320],
    7: [200, 242],
    8: [300, 320],
    9: [320, 300],
    10: [238, 200],
    11: [320, 100],
    12: [300, 84],
  };
  chartPi = 0;
  let h = `<svg class="north" viewBox="-2 -2 ${W + 4} ${W + 4}" role="img" aria-label="North Indian chart">`;
  h += `<rect class="frame" pathLength="1" x="0" y="0" width="${W}" height="${W}"/><line class="ln" pathLength="1" x1="0" y1="0" x2="${W}" y2="${W}"/><line class="ln" pathLength="1" x1="${W}" y1="0" x2="0" y2="${W}"/><polygon class="ln" pathLength="1" points="200,0 400,200 200,400 0,200"/>`;
  for (let k = 1; k <= 12; k++) {
    const sg = (asc + k - 1) % 12,
      list = cells[sg]!,
      [cx, cy] = centroid[k]!,
      [nx, ny] = numPos[k]!;
    h += `<polygon class="house ${list.some((p) => !p.tr) ? 'has' : ''} ${k === 1 ? 'asc' : ''}" data-sign="${sg}" pathLength="1" points="${poly[
      k
    ]!.map((pt) => pt.join(',')).join(' ')}"/>`;
    h += `<text class="sn" x="${nx}" y="${ny + 3}" text-anchor="middle">${sg + 1}</text>`;
    const diamond = k === 1 || k === 4 || k === 7 || k === 10;
    h += svgPlanets(cx, cy + (diamond ? -4 : 2), list, diamond ? 3 : 2, 14);
  }
  h += `<text class="sn asc" x="200" y="14" text-anchor="middle">${centre.northLabel || `${T('lagna')} · ${sign3(asc)}`}</text></svg>`;
  return h;
}
// East Indian (Bengal, Odisha): signs fixed, Aries top centre running counter-clockwise, corner boxes split by a diagonal
export function eastChart(cells: Cell[][], asc: number | null | undefined, _D: number, centre: ChartCentre): string {
  const W = 390,
    c = W / 3;
  const R: Record<number, Pt[]> = {
    0: [
      [c, 0],
      [2 * c, 0],
      [2 * c, c],
      [c, c],
    ],
    1: [
      [0, 0],
      [c, 0],
      [c, c],
    ],
    2: [
      [0, 0],
      [c, c],
      [0, c],
    ],
    3: [
      [0, c],
      [c, c],
      [c, 2 * c],
      [0, 2 * c],
    ],
    4: [
      [0, 2 * c],
      [c, 2 * c],
      [0, 3 * c],
    ],
    5: [
      [c, 2 * c],
      [c, 3 * c],
      [0, 3 * c],
    ],
    6: [
      [c, 2 * c],
      [2 * c, 2 * c],
      [2 * c, 3 * c],
      [c, 3 * c],
    ],
    7: [
      [2 * c, 2 * c],
      [3 * c, 3 * c],
      [2 * c, 3 * c],
    ],
    8: [
      [2 * c, 2 * c],
      [3 * c, 2 * c],
      [3 * c, 3 * c],
    ],
    9: [
      [2 * c, c],
      [3 * c, c],
      [3 * c, 2 * c],
      [2 * c, 2 * c],
    ],
    10: [
      [2 * c, c],
      [3 * c, 0],
      [3 * c, c],
    ],
    11: [
      [2 * c, 0],
      [3 * c, 0],
      [2 * c, c],
    ],
  };
  const cen = (pts: Pt[]): Pt => [
    pts.reduce((a, p) => a + p[0], 0) / pts.length,
    pts.reduce((a, p) => a + p[1], 0) / pts.length,
  ];
  chartPi = 0;
  let h = `<svg class="east" viewBox="-2 -2 ${W + 4} ${W + 4}" role="img" aria-label="East Indian chart"><rect class="frame" pathLength="1" x="0" y="0" width="${W}" height="${W}"/>`;
  for (let sg = 0; sg < 12; sg++) {
    const pts = R[sg]!,
      [cx, cy] = cen(pts),
      list = cells[sg]!,
      tri = pts.length === 3;
    const [p0, p1] = [pts[0]!, pts[1]!];
    h += `<polygon class="house ${list.some((p) => !p.tr) ? 'has' : ''} ${sg === asc ? 'asc' : ''}" data-sign="${sg}" pathLength="1" points="${pts.map((pt) => pt.join(',')).join(' ')}"/>`;
    h += `<text class="sn" x="${(p0[0] + p1[0]) / 2 + (tri ? (cx - (p0[0] + p1[0]) / 2) * 0.5 : 0)}" y="${(p0[1] + p1[1]) / 2 + (tri ? (cy - (p0[1] + p1[1]) / 2) * 0.5 : 12)}" text-anchor="middle">${sign3(sg)}${sg === asc ? ' · ' + (EN() ? 'Asc' : 'La') : ''}</text>`;
    h += svgPlanets(cx, cy + (tri ? 6 : 8), list, tri ? 2 : 3, 14);
  }
  h += `<text class="sn ctr" x="${W / 2}" y="${W / 2 - 4}" text-anchor="middle">${centre.title}</text><text class="sn ctr2" x="${W / 2}" y="${W / 2 + 12}" text-anchor="middle">${centre.sub}</text></svg>`;
  return h;
}
/** a chart in the chosen style; the North Indian one needs a reference sign, the first when there is none */
export const drawChart = (
  style: string | undefined,
  cells: Cell[][],
  asc: number | null | undefined,
  D: number,
  centre: ChartCentre,
): string =>
  style === 'north'
    ? northChart(cells, asc == null ? 0 : asc, D, centre)
    : style === 'east'
      ? eastChart(cells, asc, D, centre)
      : southChart(cells, asc, D, centre);

/** the birth chart in its divisional chart D, in the chosen style, with today's transits when `showTr` */
export function chartHTML(
  nc: Parameters<typeof natalPoints>[0] & { pts: { Lagna: { lon: number } } },
  P: Parameters<typeof natalPoints>[1],
  D: number,
  showTr: boolean,
): string {
  const centre = {
    title: `D${D}`,
    sub: VARGA_NAME[D]!,
    small: `${esc(S.natal!.label || `${S.natal!.d} ${MON[S.natal!.m - 1]} ${S.natal!.y}`)}${showTr ? '<br><i>italic = transit now</i>' : ''}`,
  };
  return drawChart(
    S.chartStyle,
    buildCells(natalPoints(nc, P, showTr), D),
    A.vargaSign(nc.pts.Lagna.lon, D),
    D,
    centre,
  );
}
// beside the chart: the twelve houses of this minute, each with its sign, who is in it and where its lord stands
export function skyHousesHTML(refSign: number, pts: readonly ChartInput[], fromLagna: boolean): string {
  const signOf: Record<string, number> = {};
  for (const p of pts) signOf[p.id] = Math.floor((((p.lon % 360) + 360) % 360) / 30);
  const inSign = Array.from({ length: 12 }, (): ChartInput[] => []);
  for (const p of pts) if (p.id !== 'Lagna') inSign[signOf[p.id]!]!.push(p);
  const rows = [];
  for (let h = 1; h <= 12; h++) {
    const sg = (refSign + h - 1) % 12,
      lord = A.SIGN_LORD[sg]!,
      lh = ((signOf[lord]! - refSign + 12) % 12) + 1;
    const occ = inSign[sg]!.map(
      (p) =>
        `<b class="sh-pl" style="color:var(--c-${KEY[p.id]})" title="${esc(PN(p.id))}">${AB[p.id]}${p.retro ? '<sup>R</sup>' : ''}</b>`,
    ).join('');
    rows.push(
      `<li class="${inSign[sg]!.length ? '' : 'empty'}"><span class="sh-h num">${h}</span><span class="sh-s">${HR.rashiArt(sg, 'sh-art', false)}${esc(rashiPrimary(sg))}</span><span class="sh-o">${occ || '<i>·</i>'}</span><span class="sh-l">${esc(PN(lord))} <small>in ${HOUSE_WORD[lh - 1]}</small></span></li>`,
    );
  }
  return `<div class="sc-houses"><h3>${tr(fromLagna ? 'Houses from the rising sign' : 'Houses from the Moon')}</h3><ol>${rows.join('')}</ol><p class="sc-hint">Each house's lord is the ruler of its sign; where the lord stands carries that house's matters there.</p></div>`;
}
