// The Sarvatobhadra and Kota chakras, on the 28-nakshatra scheme with Abhijit.
import { norm } from '../engine/angles';
import type { Graha } from '../engine/names';
import { navamsaSign } from './dignity';
import { NAK, NAKS, SIGNS_SA } from './gg';
import { SIGN_LORD } from './lords';
import { tithiGroup, WD_EN } from './qualities';

/** the 28 nakshatras: Abhijit between Uttara Ashadha and Shravana */
export const NAKS28 = NAKS.slice(0, 21).concat(['Abhijit'], NAKS.slice(21));
/** Abhijit: the last quarter of Uttara Ashadha and the first 1/15 of Shravana */
const ABHIJIT_START = 276 + 40 / 60;
const ABHIJIT_END = 280 + 53 / 60 + 20 / 3600;
/** the 28-scheme nakshatra (0..27) of a longitude */
export function nak28(lon: number): number {
  const l = norm(lon);
  if (l >= ABHIJIT_START && l < ABHIJIT_END) return 21;
  const n = Math.floor(l / NAK);
  return n >= 21 ? n + 1 : n;
}

// Sarvatobhadra chakra (Narapati Jayacharya): a 9×9 grid, rows top to bottom, columns left to right. The outer ring:
// the 28 nakshatras, Krittika at the top of the east (right) side, clockwise. The corners of the four rings: the
// sixteen vowels dealt clockwise from the north-east. The second ring: the avakahada consonant groups. The third
// ring: the twelve signs, Taurus at the top of the east side. The centre 3×3: the tithi groups with their weekdays.
const SBC_VOWELS: string[][] = [
  ['अ', 'आ', 'इ', 'ई'],
  ['उ', 'ऊ', 'ऋ', 'ॠ'],
  ['ऌ', 'ॡ', 'ए', 'ऐ'],
  ['ओ', 'औ', 'अं', 'अः'],
];
const SBC_CONS: Record<'right' | 'bottom' | 'left' | 'top', string[]> = {
  right: ['अ', 'व', 'क', 'ह', 'ड'],
  bottom: ['म', 'ट', 'प', 'र', 'त'],
  left: ['न', 'य', 'भ', 'ज', 'ख'],
  top: ['ग', 'स', 'द', 'च', 'ल'],
};
/** the tithi groups' cells in the centre */
export const SBC_TITHI_CELLS: Record<string, [number, number]> = {
  Nanda: [3, 4],
  Purna: [4, 3],
  Rikta: [4, 4],
  Jaya: [4, 5],
  Bhadra: [5, 4],
};
/** Sunday..Saturday → the tithi group whose cell holds that weekday */
const SBC_VARA_GROUP = ['Jaya', 'Bhadra', 'Jaya', 'Bhadra', 'Purna', 'Nanda', 'Rikta'];

type Cell =
  | { kind: 'nak'; n: number; label: string }
  | { kind: 'vowel' | 'cons'; label: string }
  | { kind: 'sign'; sign: number; label: string }
  | { kind: 'tithi'; group: string; varas: number[]; label: string };
type RC = [row: number, col: number];

function sbcGrid() {
  const g: (Cell | null)[][] = Array.from({ length: 9 }, () => Array.from({ length: 9 }, () => null));
  const put = ([r, c]: RC, cell: Cell) => {
    g[r]![c] = cell;
  };
  const nakCell: RC[] = [];
  for (let i = 0; i < 7; i++) {
    nakCell[2 + i] = [1 + i, 8]; // Krittika..Ashlesha down the right side
    nakCell[9 + i] = [8, 7 - i]; // Magha..Vishakha along the bottom, right to left
    nakCell[16 + i] = [7 - i, 0]; // Anuradha..Shravana up the left side
    nakCell[(23 + i) % 28] = [0, 1 + i]; // Dhanishta..Bharani along the top, left to right
  }
  nakCell.forEach((rc, n) => put(rc, { kind: 'nak', n, label: NAKS28[n]! }));
  for (let k = 0; k < 4; k++) {
    const v = SBC_VOWELS[k]!;
    put([k, 8 - k], { kind: 'vowel', label: v[0]! });
    put([8 - k, 8 - k], { kind: 'vowel', label: v[1]! });
    put([8 - k, k], { kind: 'vowel', label: v[2]! });
    put([k, k], { kind: 'vowel', label: v[3]! });
  }
  for (let i = 0; i < 5; i++) {
    put([2 + i, 7], { kind: 'cons', label: SBC_CONS.right[i]! });
    put([7, 6 - i], { kind: 'cons', label: SBC_CONS.bottom[i]! });
    put([6 - i, 1], { kind: 'cons', label: SBC_CONS.left[i]! });
    put([1, 2 + i], { kind: 'cons', label: SBC_CONS.top[i]! });
  }
  const signCell: RC[] = [];
  for (let i = 0; i < 3; i++) {
    signCell[1 + i] = [3 + i, 6];
    signCell[4 + i] = [6, 5 - i];
    signCell[7 + i] = [5 - i, 2];
    signCell[(10 + i) % 12] = [2, 3 + i];
  }
  signCell.forEach((rc, sg) => put(rc, { kind: 'sign', sign: sg, label: SIGNS_SA[sg]! }));
  const varaFor: Record<string, number[]> = { Nanda: [5], Purna: [4], Rikta: [6], Jaya: [0, 2], Bhadra: [1, 3] };
  for (const grp in SBC_TITHI_CELLS)
    put(SBC_TITHI_CELLS[grp]!, { kind: 'tithi', group: grp, varas: varaFor[grp]!, label: grp });
  return { g, nakCell, signCell };
}
export const SBC = sbcGrid();

/** the three vedha lines (front and two diagonals) from a nakshatra's cell, as [row, col] lists */
export function sbcLines(n: number) {
  const [r, c] = SBC.nakCell[n]!;
  const out: Record<'front' | 'left' | 'right', RC[]> = { front: [], left: [], right: [] };
  const push = (key: 'front' | 'left' | 'right', rr: number, cc: number) => {
    if (rr >= 0 && rr <= 8 && cc >= 0 && cc <= 8) out[key].push([rr, cc]);
  };
  // looking inward from the side the cell is on
  if (c === 8) {
    for (let k = 1; k <= 8; k++) {
      push('front', r, 8 - k);
      push('left', r - k, 8 - k);
      push('right', r + k, 8 - k);
    }
  } else if (c === 0) {
    for (let k = 1; k <= 8; k++) {
      push('front', r, k);
      push('left', r + k, k);
      push('right', r - k, k);
    }
  } else if (r === 0) {
    for (let k = 1; k <= 8; k++) {
      push('front', k, c);
      push('left', k, c + k);
      push('right', k, c - k);
    }
  } else {
    for (let k = 1; k <= 8; k++) {
      push('front', 8 - k, c);
      push('left', 8 - k, c - k);
      push('right', 8 - k, c + k);
    }
  }
  return out;
}

const SBC_BENEFIC: Record<string, boolean> = { Jupiter: true, Venus: true, Mercury: true, Moon: true };

/** a transiting planet: the Moon is a benefic when bright */
interface Transit {
  g: Graha;
  lon: number;
  speed: number;
  bright?: boolean;
}

/** pos: the planets now; natal: {moonLon, lagnaLon, moonSign, lagnaSign, tithi (0..29), weekday (0..6), extra:
 * [{id, lon}]} → the cells each planet's lines strike, and which natal points are struck, by benefics or malefics */
export function sarvatobhadra(
  pos: Transit[],
  natal: {
    moonLon: number;
    lagnaLon: number;
    moonSign: number;
    lagnaSign: number;
    tithi?: number | null;
    weekday?: number | null;
    extra?: { id: string; lon: number }[];
  },
) {
  type Hit = { id: string; benefic: boolean; line: string };
  const struck: Hit[][][] = Array.from({ length: 9 }, () => Array.from({ length: 9 }, () => []));
  const planets = pos.map((p) => {
    const n = nak28(p.lon);
    const lines = sbcLines(n);
    const benefic = p.g.id === 'Moon' ? !!p.bright : !!SBC_BENEFIC[p.g.id];
    for (const key in lines) {
      for (const [r, c] of lines[key as keyof typeof lines]) struck[r]![c]!.push({ id: p.g.id, benefic, line: key });
    }
    return { id: p.g.id, n, cell: SBC.nakCell[n], benefic, retro: p.speed < 0 && !p.g.node };
  });
  const points: { label: string; cell: RC; key: string; hits: Hit[]; benefic: string[]; malefic: string[] }[] = [];
  const addPt = (label: string, cell: RC, key: string) => {
    const hits = struck[cell[0]]![cell[1]]!;
    points.push({
      label,
      cell,
      key,
      hits,
      benefic: hits.filter((h) => h.benefic).map((h) => h.id),
      malefic: hits.filter((h) => !h.benefic).map((h) => h.id),
    });
  };
  addPt('birth star', SBC.nakCell[nak28(natal.moonLon)]!, 'janma');
  addPt('ascendant star', SBC.nakCell[nak28(natal.lagnaLon)]!, 'lagnaNak');
  addPt('Moon sign', SBC.signCell[natal.moonSign]!, 'moonSign');
  addPt('ascendant sign', SBC.signCell[natal.lagnaSign]!, 'lagnaSign');
  if (natal.tithi != null)
    addPt(`birth tithi group (${tithiGroup(natal.tithi)})`, SBC_TITHI_CELLS[tithiGroup(natal.tithi)!]!, 'tithi');
  if (natal.weekday != null) {
    addPt(`birth weekday (${WD_EN[natal.weekday]})`, SBC_TITHI_CELLS[SBC_VARA_GROUP[natal.weekday]!]!, 'vara');
  }
  for (const x of natal.extra || []) addPt(`star of natal ${x.id}`, SBC.nakCell[nak28(x.lon)]!, 'extra');
  return { grid: SBC.g, struck, planets, points };
}

// Kota chakra: the fort, counted from the birth star (28 with Abhijit). Position p = 1..28 from the janma nakshatra;
// each quadrant of seven runs in along a corner (the entry path) and out along a side (the exit path).
const KOTA_RING = ['Bahya', 'Prakara', 'Madhya', 'Stambha', 'Madhya', 'Prakara', 'Bahya'];
export const KOTA_RING_EN: Record<string, string> = {
  Bahya: 'outer wall',
  Prakara: 'rampart',
  Madhya: 'inner court',
  Stambha: 'pillar',
};
const KOTA_DIR = [
  ['NE', 'E'],
  ['SE', 'S'],
  ['SW', 'W'],
  ['NW', 'N'],
];
/** position p (1..28): its ring, quadrant, path and depth (0 outer .. 3 the pillar) */
export function kotaPos(p: number) {
  const q = Math.floor((p - 1) / 7);
  const k = (p - 1) % 7;
  return {
    p,
    ring: KOTA_RING[k]!,
    q,
    entry: k <= 3,
    dir: k <= 3 ? KOTA_DIR[q]![0] : KOTA_DIR[q]![1],
    depth: k <= 3 ? k : 6 - k,
  };
}
const KOTA_MALEFIC: Record<string, boolean> = { Sun: true, Mars: true, Saturn: true, Rahu: true, Ketu: true };
/** pos: the planets now; natal: {moonLon, moonSign} → the fort's cells, the planets in it and which way they move,
 * its lord (swami, of the Moon's sign) and keeper (pala, of its navamsa) */
export function kota(pos: Transit[], natal: { moonLon: number; moonSign: number }) {
  const janma = nak28(natal.moonLon);
  type Entry = {
    id: string;
    p: number;
    n: number;
    ring: string;
    dir: string | undefined;
    entryPath: boolean;
    depth: number;
    inward: boolean;
    malefic: boolean;
  };
  const cells: ({ n: number; label: string | undefined; planets: Entry[] } & ReturnType<typeof kotaPos>)[] = [];
  for (let p = 1; p <= 28; p++) {
    const n = (janma + p - 1) % 28;
    cells.push(Object.assign({ n, label: NAKS28[n], planets: [] as Entry[] }, kotaPos(p)));
  }
  const planets = pos.map((pl) => {
    const n = nak28(pl.lon);
    const p = ((n - janma + 28) % 28) + 1;
    const k = kotaPos(p);
    const retro = pl.speed < 0 && !pl.g.node;
    // the nodes move backward
    const fwd = pl.g.node ? false : !retro;
    // on an entry path forward motion goes inward; on an exit path, outward
    const inward = k.entry ? fwd : !fwd;
    const entry: Entry = {
      id: pl.g.id,
      p,
      n,
      ring: k.ring,
      dir: k.dir,
      entryPath: k.entry,
      depth: k.depth,
      inward,
      malefic: !!KOTA_MALEFIC[pl.g.id],
    };
    cells[p - 1]!.planets.push(entry);
    return entry;
  });
  const swami = SIGN_LORD[natal.moonSign];
  const pala = SIGN_LORD[navamsaSign(natal.moonLon)];
  const inside = planets.filter((x) => x.ring === 'Stambha' || x.ring === 'Madhya');
  const malIn = inside.filter((x) => x.malefic);
  const benIn = inside.filter((x) => !x.malefic);
  const malEntering = planets.filter((x) => x.malefic && x.entryPath && x.inward && x.ring !== 'Stambha');
  const benLeaving = planets.filter((x) => !x.malefic && !x.entryPath && !x.inward);
  const find = (id: string | undefined) => planets.find((x) => x.id === id);
  return {
    janma,
    cells,
    planets,
    swami,
    pala,
    swamiPos: find(swami),
    palaPos: find(pala),
    malIn,
    benIn,
    malEntering,
    benLeaving,
  };
}
