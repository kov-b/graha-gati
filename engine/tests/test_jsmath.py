import datetime as dt
import math

from astrology_core._jsmath import datetime_to_jd, jd_to_ms, js_mod, ms_to_jd, norm360, utc_ms, wrap180


def test_js_mod_keeps_the_sign_of_the_dividend():
    assert js_mod(-7, 360) == -7
    assert js_mod(7, 360) == 7
    assert js_mod(-367.5, 360) == -7.5
    assert (-7) % 360 == 353  # what plain Python would have given


def test_norm360_matches_the_original_rule():
    assert norm360(360.0) == 0.0
    assert norm360(-1.0) == 359.0
    assert norm360(720.25) == 0.25
    assert norm360(-0.0) == 0.0
    # the original never adds 360 to a positive value, so exact boundaries stay exact
    assert norm360(120.0) == 120.0
    tiny = -1e-15
    assert 0 <= norm360(tiny) < 360


def test_wrap180_is_a_signed_difference():
    assert wrap180(190) == -170
    assert wrap180(-190) == 170
    assert wrap180(180) == -180
    assert wrap180(0) == 0


def test_utc_ms_normalises_like_date_utc():
    # day 32 of September is 2 October; month 13 is January of the next year
    assert utc_ms(2026, 9, 32) == utc_ms(2026, 10, 2)
    assert utc_ms(2026, 13, 1) == utc_ms(2027, 1, 1)
    assert utc_ms(1970, 1, 1) == 0
    assert utc_ms(2000, 1, 1, 12) == 946728000000


def test_julian_day_round_trip():
    assert ms_to_jd(0) == 2440587.5
    assert jd_to_ms(2451545.0) == 946728000000
    when = dt.datetime(2000, 1, 1, 12, tzinfo=dt.UTC)
    assert datetime_to_jd(when) == 2451545.0
    assert math.isclose(datetime_to_jd(when.astimezone(dt.timezone(dt.timedelta(hours=5, minutes=30)))), 2451545.0)
