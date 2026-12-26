"""The deity and the emblem of the birth star (ADR 0142)."""

from __future__ import annotations

from pathlib import Path

import pytest

from astroforge_api.ai import emblems, policy, positions, public
from astrology_core.constants import NAKSHATRAS

CHART = positions.parse((Path(__file__).parent / "fixtures" / "ask_context_positions.txt").read_text())


def test_every_star_has_one():
    assert list(emblems.OF) == list(NAKSHATRAS)


@pytest.mark.parametrize(("question", "asked"), [
    ("Getting inked on Friday and I want the symbol of my nakshatra on my wrist. Which one is mine, and what does its symbol look like?", True),
    ("Which god belongs to my birth star?", True), ("मेरे नक्षत्र का प्रतीक क्या है?", True), ("whats my nakshatra emblem", True),
    ("What is my nakshatra?", False), ("Is my tenth house empty?", False), ("Is a tattoo a good idea this year?", False),
])  # fmt: skip
def test_who_asks_for_it_is_told_and_nobody_else(question, asked):
    """Given with every chart, it stood in an answer about an empty house: "emblem ox-drawn chariot (this app's own list)"."""
    assert emblems.asked(question) == asked
    assert "BIRTH STAR" not in public.chart_message(CHART).content
    assert emblems.told("Rohini") == (
        "THE BIRTH STAR, Rohini: its deity Brahma (Prajapati), its emblem ox-drawn chariot (this app's own list, no old text)."
    )


@pytest.mark.parametrize(("answer", "caution"), [
    ("Your star is Chitra, and its emblem is a bright jewel or pearl.", False),  # a picture, and nothing to wear
    ("Its symbol looks like a pearl.", False),
    ("The old texts tie the pearl to the Moon.", True),
    ("Its emblem is a pearl. The texts also praise the pearl as a stone of the Moon.", True),
])  # fmt: skip
def test_a_drawn_pearl_is_no_gemstone_to_wear(answer, caution):
    assert (policy.GEM_NOTE in policy.with_gemstone_note(answer)) == caution
