// The Kundali engine, window.KIT: the birth chart (positions, dignities, vargas, aspects, ashtakavarga, dashas, Shadbala,
// panchanga, Jaimini), its yogas and doshas, transits and their written reading, and the Parashari extras, all on the
// engine's positions (window.GG) and the classical tools (window.ASTRO).
import { analyse } from './analyse';
import { calFromJD, jdNow, setTrueNode, sunriseJD, sunsetJD } from './base';
import { buildChart } from './chart';
import {
  AD_RELATION,
  argala,
  avasthasExtra,
  dashaPhala,
  GRAHA_MULT,
  kundaliExtras,
  nabhasaFull,
  trikonaReduce,
  pindas,
  RASI_MULT,
} from './extras';
import { GBEN, gochar, TARA, VEDHA } from './gochar';
import { howCommon } from './how-common';
import { avVariant, dg, dms, dSign, nakOf, nodeAspects, setAvVariant, setNodeAspects, sg } from './helpers';
import { gocharSummary } from './summary';
import { AVT, DEB, EXA, G7A, G9A, GLY, LRD, MTRI, NAKL9, NAKN, OWNS, SGN, SPASP, VARGAS, VY9 } from './tables';
import {
  BHAVA_LORD,
  DASHA_PHALA,
  KARAKAMSA_PLANET,
  KARAKAMSA_SIGN,
  LAJJITADI_EFFECT,
  LAJJITADI_EN,
  NABHASA_EFFECT,
  SAYANADI_EN,
  SAYANADI_TONE,
  YOGAKARAKA,
} from './texts';

// the names the rest of the page reads
const KIT = {
  buildChart,
  analyse,
  gochar,
  gocharSummary,
  kundaliExtras,
  nabhasaFull,
  howCommon,
  trikonaReduce,
  avasthasExtra,
  argala,
  pindas,
  dashaPhala,
  AD_RELATION,
  BHAVA_LORD,
  YOGAKARAKA,
  KARAKAMSA_SIGN,
  KARAKAMSA_PLANET,
  DASHA_PHALA,
  NABHASA_EFFECT,
  LAJJITADI_EN,
  LAJJITADI_EFFECT,
  SAYANADI_EN,
  SAYANADI_TONE,
  SGN,
  LRD,
  NAKN,
  NAKL9,
  G7A,
  G9A,
  EXA,
  DEB,
  OWNS,
  MTRI,
  SPASP,
  VARGAS,
  dSign,
  nakOf,
  AVT,
  VY9,
  GLY,
  jdNow,
  sg,
  dg,
  dms,
  calFromJD,
  setTrueNode,
  setAvVariant,
  avVariant,
  setNodeAspects,
  nodeAspects,
  TARA,
  GBEN,
  VEDHA,
  sunriseJD,
  sunsetJD,
  RASI_MULT,
  GRAHA_MULT,
};

(window as unknown as { KIT: typeof KIT }).KIT = KIT;
