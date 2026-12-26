# The sky's embedded data

`build.mjs` makes `/js/sky-textures.js` (`window.GG_SKYTEX`) and `/js/stars.js` (`window.GG_SKY`) from these files.

- `textures/`: the Milky Way and the Moon, small, for the time until the large pictures load. From
  [Solar System Scope](https://www.solarsystemscope.com/textures/), CC BY 4.0.
- `stars.bin`, `stars-meta.json`: d3-celestial's `stars.14.json` (BSD-3-Clause; data from the XHIP catalogue) to
  magnitude 8.5.

`stars.bin` holds `n` stars of 6 bytes, little-endian: right ascension (uint16, times 360 / 65535 degrees),
declination (int16, times 90 / 32767 degrees), visual magnitude (uint8, / 20 minus 2) and B-V colour (uint8, / 60 minus
0.5). `stars-meta.json` holds `n` (the number of stars, brightest first), `n2d` (how many of them the flat 2D sky
draws), `yoga` (for each of the 27 nakshatras, the index of its star) and `named` (index → [Sanskrit name, English
name]).
