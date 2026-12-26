"""Every computed fact for 50 birth charts, against the original engine.

Covers points (both node types), aspects under the three node traditions, ascendant, MC, sidereal time,
obliquity, nutation, house cusps under three systems, bhava placement, the 16 vargas, dignity, combustion,
gandanta, KP lords, dasavarga, ashtakavarga, Kala Sarpa, Vimshottari under both year lengths, the
panchanga at birth with start/end times, and sunrise/sunset/transit for both horizon rules.
"""

from __future__ import annotations

import math

import pytest
from golden_util import ANGLE_TOL, SEARCH_TOL, angle_diff, golden

from astrology_core.ashtakavarga import AshtakavargaLists, ashtakavarga, kala_sarpa
from astrology_core.aspects import NodeAspects, Point, relations
from astrology_core.astronomy import ascendant, gmst, midheaven, obliquity, sun_event
from astrology_core.ayanamsa import ayanamsa_value, nutation
from astrology_core.constants import GRAHAS, YOGA_NAMES
from astrology_core.dasha import dasha_at, vimshottari
from astrology_core.dignity import (
    DIGNITY_LABEL,
    DIGNITY_PLAIN,
    combustion,
    dignity,
    gandanta,
    is_vargottama,
    nakshatra_28,
    navamsa_sign,
    star_lord,
    sub_lord,
)
from astrology_core.houses import HouseSystem, bhava_of, house_cusps
from astrology_core.panchanga import (
    elongation,
    karana_index,
    karana_info,
    karana_name,
    lunar_month,
    nakshatra_info,
    paksha,
    tithi_index,
    tithi_info,
    yoga_index,
    yoga_info,
)
from astrology_core.positions import describe, longitude_speed, motion_code
from astrology_core.vargas import dasavarga, varga_longitude, varga_sign

CASES = golden("charts.json")["cases"]
IDS = [c["input"]["id"] for c in CASES]


def _close(a: float | None, b: float | None, tol: float = ANGLE_TOL) -> bool:
    if a is None or b is None:
        return a is None and b is None
    return abs(a - b) <= tol


def _points(case, true_node):
    jd, lat, lon = case["jd"], case["input"]["lat"], case["input"]["lon"]
    pts = {}
    for g in GRAHAS:
        l, s = longitude_speed(g, jd, true_node=true_node)
        pts[g.id] = (l, s)
    pts["Lagna"] = (ascendant(jd, lat, lon), 0.0)
    return pts


@pytest.mark.parametrize("case", CASES, ids=IDS)
@pytest.mark.parametrize("node", ["mean", "true"])
def test_points_signs_nakshatras_padas_motion(case, node):
    tn = node == "true"
    exp = case["by_node"][node]
    pts = _points(case, tn)
    for gid, (lon, speed) in pts.items():
        e = exp["pts"][gid]
        assert angle_diff(lon, e["lon"]) <= ANGLE_TOL, gid
        assert abs(speed - e["speed"]) <= ANGLE_TOL, gid
        d = describe(lon)
        assert (d.sign, d.nak, d.pada, d.pada_index) == (
            e["d"]["sign"],
            e["d"]["nak"],
            e["d"]["pada"],
            e["d"]["padaIdx"],
        ), gid
        assert abs(d.deg - e["d"]["deg"]) <= ANGLE_TOL
        if gid != "Lagna":
            g = next(x for x in GRAHAS if x.id == gid)
            assert (speed < 0 and not g.node) == e["retro"], gid
            assert motion_code(g, speed, tn) == e["motion"], gid
    signs = {gid: describe(lon).sign for gid, (lon, _) in pts.items()}
    assert signs == exp["signs"]
    assert (exp["moonNak"], exp["moonSign"], exp["lagnaSign"]) == (
        describe(pts["Moon"][0]).nak,
        signs["Moon"],
        signs["Lagna"],
    )


@pytest.mark.parametrize("case", CASES, ids=IDS)
@pytest.mark.parametrize("node", ["mean", "true"])
def test_ashtakavarga_both_lists_and_kala_sarpa(case, node):
    exp = case["by_node"][node]
    pts = _points(case, node == "true")
    signs = {gid: describe(lon).sign for gid, (lon, _) in pts.items()}
    for lists, key in ((AshtakavargaLists.BPHS, "av"), (AshtakavargaLists.COMMON, "avCommon")):
        av = ashtakavarga(signs, lists)
        assert {p: list(v) for p, v in av.bav.items()} == exp[key]["bav"], lists
        assert list(av.sav) == exp[key]["sav"], lists
        assert sum(av.sav) == 337, lists  # invariant: the lists hold 337 bindus in total either way
    assert kala_sarpa({g.id: pts[g.id][0] for g in GRAHAS}) == exp["kalaSarpa"]


@pytest.mark.parametrize("case", CASES, ids=IDS)
@pytest.mark.parametrize("node", ["mean", "true"])
@pytest.mark.parametrize("mode", list(NodeAspects))
def test_aspects_conjunctions_and_war(case, node, mode):
    pts = _points(case, node == "true")
    points = [Point(g.id, pts[g.id][0], describe(pts[g.id][0]).sign) for g in GRAHAS]
    rel = relations(points, mode)
    exp = case["by_node"][node]["relations"][mode.value]
    for gid, r in rel.items():
        e = exp[gid]
        assert r.yuti == e["yuti"], gid
        assert [x[0] for x in r.close] == [x["id"] for x in e["close"]], gid
        assert all(abs(x[1] - y["sep"]) <= ANGLE_TOL for x, y in zip(r.close, e["close"], strict=True))
        assert r.yuddha == e["yuddha"], gid
        assert r.aspects == e["aspects"], gid
        assert r.aspected_by == e["aspectedBy"], gid


@pytest.mark.parametrize("case", CASES, ids=IDS)
def test_astronomy_houses_and_bhavas(case):
    jd, lat, lon = case["jd"], case["input"]["lat"], case["input"]["lon"]
    assert abs(ayanamsa_value(jd) - case["ayanamsa"]) <= ANGLE_TOL
    assert angle_diff(ascendant(jd, lat, lon), case["ascendant"]) <= ANGLE_TOL
    assert angle_diff(midheaven(jd, lon), case["mc"]) <= ANGLE_TOL
    assert abs(obliquity(jd) - case["obliquity"]) <= ANGLE_TOL
    assert angle_diff(gmst(jd), case["gmst"]) <= ANGLE_TOL
    dpsi, deps = nutation(jd)
    assert abs(dpsi - case["nutation"]["dpsi"]) <= 1e-12 and abs(deps - case["nutation"]["deps"]) <= 1e-12
    pts = _points(case, False)
    for sys in HouseSystem:
        h = house_cusps(jd, lat, lon, sys)
        e = case["houses"][sys.value]
        assert h.system.value == e["system"], sys
        assert all(angle_diff(a, b) <= ANGLE_TOL for a, b in zip(h.cusps, e["cusps"], strict=True)), sys
        assert all(angle_diff(a, b) <= ANGLE_TOL for a, b in zip(h.sandhi, e["sandhi"], strict=True)), sys
        assert {gid: bhava_of(l, h) for gid, (l, _) in pts.items()} == e["bhava"], sys


@pytest.mark.parametrize("case", CASES, ids=IDS)
def test_vargas_dignity_combustion_and_lords(case):
    pts = _points(case, False)
    sun = pts["Sun"][0]
    for gid, (lon, speed) in pts.items():
        e = case["points"][gid]
        assert {str(d): varga_sign(lon, d) for d in map(int, e["varga"])} == e["varga"], gid
        for d, v in e["vargaLon"].items():
            assert _close(varga_longitude(lon, int(d)), v), (gid, d)
        assert navamsa_sign(lon) == e["navamsa"]
        assert is_vargottama(lon) == e["vargottama"]
        g = gandanta(lon)
        assert (None if g is None else {"junction": g.junction, "offset": g.offset}) == (
            None
            if e["gandanta"] is None
            else {
                "junction": e["gandanta"]["junction"],
                "offset": pytest.approx(e["gandanta"]["offset"], abs=ANGLE_TOL),
            }
        )
        assert (star_lord(lon), sub_lord(lon), nakshatra_28(lon)) == (e["starLord"], e["subLord"], e["nak28"])
        dg = dignity(gid, lon)
        if "dignity" in e:
            x = e["dignity"]
            assert dg is not None and dg.key == x["key"] and DIGNITY_LABEL[dg.key] == x["label"]
            assert DIGNITY_PLAIN[dg.key] == x["plain"]
            assert abs(dg.to_exact - x["toExact"]) <= ANGLE_TOL
            assert (dg.exaltation_sign, dg.debilitation_sign, dg.exaltation_degree, dg.sign_lord) == (
                x["exSign"],
                x["dbSign"],
                x["exDeg"],
                x["signLord"],
            )
        else:
            assert dg is None
        cb = combustion(gid, lon, sun, speed < 0)
        if "combustion" in e:
            assert cb is not None and cb.combust == e["combustion"]["combust"] and cb.limit == e["combustion"]["limit"]
            assert abs(cb.distance - e["combustion"]["dist"]) <= ANGLE_TOL
        else:
            assert cb is None
        if "dasavarga" in e:
            dv = dasavarga(gid, lon)
            assert dv is not None
            assert (dv.count, dv.name, list(dv.divisions)) == (
                e["dasavarga"]["count"],
                e["dasavarga"]["name"],
                e["dasavarga"]["hits"],
            )


@pytest.mark.parametrize("case", CASES, ids=IDS)
@pytest.mark.parametrize("year", ["solar", "savana"])
def test_vimshottari(case, year):
    e = case["dasha"][year]
    moon = _points(case, False)["Moon"][0]
    v = vimshottari(moon, case["jd"], e["yearLen"])
    assert v.first_lord == e["lord0"]
    assert abs(v.balance_years - e["balanceYears"]) <= 1e-9
    for p, x in zip(v.mahadashas, e["md"], strict=True):
        assert p.lord == x["lord"] and abs(p.start - x["start"]) <= 1e-9 and abs(p.end - x["end"]) <= 1e-9
    for at in e["at"]:
        run = dasha_at(v.mahadashas, at["jd"])
        if at["md"] is None:
            assert run is None
            continue
        assert run is not None
        for got, want in ((run.mahadasha, at["md"]), (run.antardasha, at["ad"]), (run.pratyantardasha, at["pd"])):
            assert got.lord == want["lord"]
            assert abs(got.start - want["start"]) <= 1e-9 and abs(got.end - want["end"]) <= 1e-9


@pytest.mark.parametrize("case", CASES, ids=IDS)
def test_panchanga_at_birth(case):
    jd = case["jd"]
    e = case["panchanga"]
    assert abs(elongation(jd) - e["elong"]) <= ANGLE_TOL
    t = tithi_info(jd)
    assert (t.index, t.name, t.paksha, t.number) == (
        e["tithi"]["idx"],
        e["tithi"]["name"],
        e["tithi"]["paksha"],
        e["tithi"]["num"],
    )
    assert _close(t.start, e["tithi"]["start"], SEARCH_TOL) and _close(t.end, e["tithi"]["end"], SEARCH_TOL)
    assert abs(t.fraction - e["tithi"]["frac"]) <= 1e-9
    y = yoga_info(jd)
    assert (y.index, y.name) == (e["yoga"]["idx"], e["yoga"]["name"])
    assert _close(y.start, e["yoga"]["start"], SEARCH_TOL) and _close(y.end, e["yoga"]["end"], SEARCH_TOL)
    k = karana_info(jd)
    assert (k.index, k.name) == (e["karana"]["idx"], e["karana"]["name"])
    assert _close(k.start, e["karana"]["start"], SEARCH_TOL) and _close(k.end, e["karana"]["end"], SEARCH_TOL)
    n = nakshatra_info(jd)
    assert (n.index, n.name, n.pada) == (e["nakshatra"]["idx"], e["nakshatra"]["name"], e["nakshatra"]["pada"])
    assert _close(n.start, e["nakshatra"]["start"], SEARCH_TOL) and _close(n.end, e["nakshatra"]["end"], SEARCH_TOL)
    assert e["tithiName"] == t.name and e["paksha"] == paksha(tithi_index(jd))
    assert e["karanaName"] == karana_name(karana_index(jd)) and e["yogaName"] == YOGA_NAMES[yoga_index(jd)]
    lm = lunar_month(jd)
    if e["lunarMonth"] is None:
        assert lm is None
    else:
        assert lm is not None and lm.name == e["lunarMonth"]["name"] and lm.adhika == e["lunarMonth"]["adhika"]
        assert _close(lm.start, e["lunarMonth"]["start"], SEARCH_TOL) and _close(
            lm.end, e["lunarMonth"]["end"], SEARCH_TOL
        )
        assert lm.kshaya == e["lunarMonth"].get("kshaya", False)


@pytest.mark.parametrize("case", CASES, ids=IDS)
def test_sunrise_sunset_transit(case):
    jd, lat, lon = case["jd"], case["input"]["lat"], case["input"]["lon"]
    for key, h0 in (("-0.8333", -0.8333), ("0", 0.0)):
        e = case["sun"][key]
        noon = math.floor(jd + lon / 360 - 0.5) + 1 - lon / 360
        assert noon == e["localNoon"]
        rise = sun_event(noon, lat, lon, "rise", h0)
        sset = sun_event(noon, lat, lon, "set", h0)
        if rise is not None and jd < rise:
            rise = sun_event(noon - 1, lat, lon, "rise", h0)
            sset = sun_event(noon - 1, lat, lon, "set", h0)
        assert _close(rise, e["rise"]) and _close(sset, e["set"]), key
        assert _close(sun_event(noon, lat, lon, "transit", h0), e["transit"]), key
