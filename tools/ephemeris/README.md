# The tables of the planets, from NASA/JPL DE440

The engine reads two files: `ephemeris.json` (positions) and `eclipses.json`, both in `engine/src/astrology_core/data/`. These scripts make
them from JPL's DE440, which is free to use with credit (Park et al. 2021, AJ 161:105). Nothing here is needed to run or test the app.

```bash
uv sync --group ephemeris
uv run python tools/ephemeris/fetch.py        # 31 MB from NAIF, once, and the measured rotation of the Earth
uv run python tools/ephemeris/build.py        # positions; --check compares with the file that is there
uv run python tools/ephemeris/eclipses.py     # eclipses, about 3 minutes; --check as well
uv run python tools/ephemeris/verify.py       # how far the tables are from a direct computation
uv run python tools/ephemeris/accuracy.py     # the engine against JPL Horizons; needs no kernel
```

`jpl.py` has the arithmetic: light time, aberration, precession, the Lahiri ayanamsa, the nodes and Delta T. `horizons.py` fetched the positions
that `accuracy.py` compares with. Refresh Delta T (`delta_t.json`) about once a year, rebuild, and raise `CALC_VERSION`.
