// The page's astronomy engine, window.GG. It decodes the ephemeris samples (Lahiri sidereal, geocentric apparent,
// computed from NASA/JPL DE440 by tools/ephemeris, ADR 0127), interpolates positions and speeds, and finds pada,
// nakshatra and sign changes and stations; all in the browser, synchronous and offline.
import {
  AYANAMSAS,
  ayanamsaDelta,
  ayanamsaKey,
  ayanamsaName,
  nutation,
  setAyanamsa,
  trueCitraOffset,
  withLahiri,
} from './ayanamsa';
import { getMeta, getSeries, init, range } from './ephemeris';
import { changeTarget, dms, fmtDMS, padaLabel, signName } from './format';
import { BY_ID, GRAHAS, NAK, NAKS, PADA, SIGNS_EN, SIGNS_SA } from './names';
import { ayanamsa, describe, lon, lonSpeed, motion } from './positions';
import { changesBetween, findChange, findStation, nextChange, nextStation, prevChange, prevStation } from './search';
import { runSelfTest, TESTS } from './selftest';
import { evalSeries } from './series';
import {
  hhmm,
  initTzHist,
  jdToMs,
  msToJd,
  resolveLocal,
  tzOffsetMin,
  tzOffsetSec,
  tzParts,
  zonedToUtc,
} from './timezones';

// the names the rest of the page reads
const GG = {
  init,
  range,
  get meta() {
    return getMeta();
  },
  GRAHAS,
  BY_ID,
  SIGNS_SA,
  SIGNS_EN,
  NAKS,
  NAK,
  PADA,
  lon,
  lonSpeed,
  ayanamsa,
  describe,
  motion,
  findChange,
  findStation,
  nextChange,
  prevChange,
  nextStation,
  prevStation,
  changesBetween,
  dms,
  fmtDMS,
  signName,
  padaLabel,
  changeTarget,
  tzParts,
  tzOffsetMin,
  tzOffsetSec,
  resolveLocal,
  initTzHist,
  zonedToUtc,
  msToJd,
  jdToMs,
  hhmm,
  runSelfTest,
  TESTS,
  AYANAMSAS,
  setAyanamsa,
  ayanamsaName,
  ayanamsaKey,
  ayanamsaDelta,
  withLahiri,
  trueCitraOffset,
  nutation,
  _evalSeries: evalSeries,
  _series: getSeries,
};

/** the engine's interface, for the scripts built on it: they read window.GG */
export type Engine = typeof GG;

(window as unknown as { GG: Engine }).GG = GG;
