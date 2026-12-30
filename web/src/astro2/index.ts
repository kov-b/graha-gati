// More classical tools, added to window.ASTRO: eclipses seen from a place (Besselian elements, lunar contacts), the Yogini
// and Chara (Jaimini) dashas and chara karakas, house cusps (Sripati, Placidus, equal) and bhava chalit, Shadbala, Tajika
// Varshaphal (solar return, Muntha, panchavargeeya bala, Varshesha, sahams, Mudda dasha, Tajika aspects), the Sudarshana
// chakra, Pancha Pakshi, Gowri panchangam and the alert feed.
import { alertEvents } from './alerts';
import { A, EXALT, FRIENDS, relation } from './base';
import {
  CHARA_LORDS,
  charaAt,
  charaDasha,
  charaKarakas,
  charaSub,
  KARAKAS,
  SAVYA,
  YOGINI_TONE,
  YOGINIS,
  yogini,
  yoginiAt,
  yoginiSub,
} from './dashas';
import {
  ACT_RANK,
  ACT_TA,
  ACTS,
  BIRD_REL,
  BIRD_TA,
  BIRDS,
  birthBird,
  GOWRI,
  GOWRI_NAMES,
  gowri,
  pakshiRulers,
  panchapakshi,
  PP,
  sudarshana,
} from './days';
import { eclipseLocal, lunarLocal, solarLocal, sunAlt } from './eclipse-local';
import { bhavaOf, houseCusps, mcLon } from './houses';
import { drishtiValue, meanLon, MIN_REQ, NAISARGIKA, SV_VARGAS, shadbala } from './shadbala';
import {
  DEEPTAMSA,
  drekkanaLord,
  HADDA,
  haddaLord,
  muddaDasha,
  MUNTHA_PHALA,
  panchavargeeya,
  SAHAMS,
  sahams,
  solarReturn,
  tajikaAspect,
  tajikaYoga,
  TRI_LORD,
  varshaphal,
} from './tajika';

// the names the rest of the page reads
const ASTRO2 = {
  relation,
  FRIENDS_TABLE: FRIENDS,
  EXALT_DEG: EXALT,
  eclipseLocal,
  solarLocal,
  lunarLocal,
  sunAlt,
  YOGINIS,
  yogini,
  yoginiSub,
  yoginiAt,
  YOGINI_TONE,
  SAVYA,
  charaDasha,
  charaSub,
  charaAt,
  charaKarakas,
  KARAKAS,
  CHARA_LORDS,
  houseCusps,
  bhavaOf,
  mcLon,
  shadbala,
  drishtiValue,
  meanLon,
  NAISARGIKA,
  MIN_REQ,
  SV_VARGAS,
  solarReturn,
  varshaphal,
  panchavargeeya,
  tajikaAspect,
  tajikaYoga,
  sahams,
  muddaDasha,
  MUNTHA_PHALA,
  SAHAMS,
  HADDA,
  haddaLord,
  drekkanaLord,
  DEEPTAMSA,
  TRI_LORD,
  sudarshana,
  BIRDS,
  BIRD_TA,
  ACTS,
  ACT_TA,
  ACT_RANK,
  birthBird,
  BIRD_REL,
  panchapakshi,
  PP,
  pakshiRulers,
  gowri,
  GOWRI,
  GOWRI_NAMES,
  alertEvents,
};

/** what this part adds to ASTRO, for the scripts built on it */
export type Astro2 = typeof ASTRO2;

Object.assign(A, ASTRO2);
